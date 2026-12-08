import type { Database } from "../db/index.js";
import {
  addJobWatcher,
  countJobsToday,
  countUsageInPeriod,
  countUserActiveRequests,
  createJob,
  createUsageLog,
  findActiveCategoryById,
  findActiveJobForCoverage,
  findCoverageByCategoryAndRegion,
  findOrCreateCoverage,
  findRegionByCode,
  findRegionsByParent,
  getSetting,
  getUserMonthlyRequestQuota,
  isJobWatchedByUser,
} from "../models/request.repository.js";

type RequestInput = {
  region_code?: string;
  regency_code?: string;
  category_id: number;
};

type ServiceError = {
  ok: false;
  status: 400 | 404 | 429;
  code: "invalid_region" | "category_not_found" | "region_not_found" |
    "monthly_quota" | "concurrent_quota" | "global_daily_limit";
  error: string;
};

type RequestItem = {
  region_code: string;
  status: "fresh" | "queued" | "running";
  job: { id: number; type: string; status: string } | null;
  usage_log: {
    user_id: number;
    kind: "data_request";
    amount: number;
    period: string;
    ref_job_id: number;
  } | null;
};

function settingNumber(value: string | null, fallback: number): number {
  if (value === null) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function makeError(
  status: ServiceError["status"],
  code: ServiceError["code"],
  error: string,
): ServiceError {
  return { ok: false, status, code, error };
}

export async function createDataRequest(
  db: Database,
  userId: number,
  userRole: "admin" | "user",
  input: RequestInput,
  now = Math.floor(Date.now() / 1000),
) {
  const category = await findActiveCategoryById(db, input.category_id);
  if (!category) {
    return makeError(404, "category_not_found", "Kategori tidak ditemukan.");
  }

  let districts: Array<{
    code: string;
    name: string;
    regencyCode: string;
    regencyName: string;
  }>;
  let level: 2 | 3;

  if (input.region_code) {
    const region = await findRegionByCode(db, input.region_code);
    if (!region) {
      return makeError(404, "region_not_found", "Wilayah tidak ditemukan.");
    }
    if (region.level !== 3 || !region.parentCode) {
      return makeError(400, "invalid_region", "region_code harus level 3 (kecamatan).");
    }
    const parent = await findRegionByCode(db, region.parentCode);
    if (!parent || parent.level !== 2) {
      return makeError(400, "invalid_region", "Wilayah kecamatan tidak memiliki kabupaten/kota yang valid.");
    }
    districts = [{
      code: region.code,
      name: region.name,
      regencyCode: parent.code,
      regencyName: parent.name,
    }];
    level = 3;
  } else if (input.regency_code) {
    const regency = await findRegionByCode(db, input.regency_code);
    if (!regency) {
      return makeError(404, "region_not_found", "Wilayah tidak ditemukan.");
    }
    if (regency.level !== 2) {
      return makeError(400, "invalid_region", "regency_code harus level 2 (kabupaten/kota).");
    }
    const children = await findRegionsByParent(db, regency.code);
    if (children.length === 0) {
      return makeError(400, "invalid_region", "Tidak ada kecamatan di wilayah ini.");
    }
    districts = children
      .filter((child) => child.level === 3)
      .map((child) => ({
        code: child.code,
        name: child.name,
        regencyCode: regency.code,
        regencyName: regency.name,
      }));
    level = 2;
  } else {
    return makeError(400, "invalid_region", "region_code atau regency_code wajib diberikan.");
  }

  if (districts.length === 0) {
    return makeError(400, "invalid_region", "Tidak ada kecamatan di wilayah ini.");
  }

  const period = new Date(now * 1000).toISOString().slice(0, 7);
  const freshnessDays = settingNumber(
    await getSetting(db, `stale_days.${category.freshnessGroup}`),
    category.freshnessGroup === "stable" ? 60 : 30,
  );
  const monthlyDefault = settingNumber(
    await getSetting(db, "quota.data_request.monthly"),
    10,
  );
  const concurrentLimit = settingNumber(
    await getSetting(db, "quota.data_request.concurrent"),
    2,
  );
  const dailyLimit = settingNumber(
    await getSetting(db, "quota.global.jobs_daily"),
    50,
  );

  const result = await db.transaction(async (tx) => {
    const monthlyOverride = await getUserMonthlyRequestQuota(tx, userId);
    const monthlyLimit = monthlyOverride ?? monthlyDefault;
    const usedMonthly = await countUsageInPeriod(tx, userId, "data_request", period);
    const activeCount = await countUserActiveRequests(tx, userId);
    const jobsToday = await countJobsToday(tx, "scrape", now);

    const states = [];
    for (const district of districts) {
      const currentCoverage = await findCoverageByCategoryAndRegion(
        tx,
        category.id,
        district.code,
      );
      if (!currentCoverage) {
        states.push({ district, coverage: null, activeJob: null, fresh: false });
        continue;
      }

      const activeJob = await findActiveJobForCoverage(tx, currentCoverage.id);
      const isFresh =
        currentCoverage.status === "done" &&
        currentCoverage.lastFetchedAt !== null &&
        now - currentCoverage.lastFetchedAt < freshnessDays * 86400;
      states.push({
        district,
        coverage: currentCoverage,
        activeJob,
        fresh: isFresh && !activeJob,
      });
    }

    const newRequests = states.filter((state) => !state.fresh && !state.activeJob).length;
    let newSubscriptions = 0;
    for (const state of states) {
      if (
        state.activeJob &&
        state.activeJob.requestedBy !== userId &&
        !(await isJobWatchedByUser(tx, state.activeJob.id, userId))
      ) {
        newSubscriptions += 1;
      }
    }
    if (userRole !== "admin") {
      if (usedMonthly + newRequests > monthlyLimit) {
        return makeError(
          429,
          "monthly_quota",
          `Kuota bulanan tidak mencukupi: ${usedMonthly}/${monthlyLimit} digunakan, ${newRequests} dibutuhkan.`,
        );
      }
      if (activeCount + newRequests + newSubscriptions > concurrentLimit) {
        return makeError(
          429,
          "concurrent_quota",
          `Kuota concurrent tidak mencukupi: ${activeCount}/${concurrentLimit} job aktif, ${newRequests + newSubscriptions} dibutuhkan.`,
        );
      }
      if (jobsToday + newRequests > dailyLimit) {
        return makeError(
          429,
          "global_daily_limit",
          `Batas job harian tidak mencukupi: ${jobsToday}/${dailyLimit} job dibuat, ${newRequests} dibutuhkan.`,
        );
      }
    }

    const items: RequestItem[] = [];
    for (const state of states) {
      if (state.fresh) {
        items.push({
          region_code: state.district.code,
          status: "fresh",
          job: null,
          usage_log: null,
        });
        continue;
      }

      if (state.activeJob) {
        await addJobWatcher(tx, state.activeJob.id, userId);
        items.push({
          region_code: state.district.code,
          status: state.activeJob.status as "queued" | "running",
          job: {
            id: state.activeJob.id,
            type: state.activeJob.type,
            status: state.activeJob.status,
          },
          usage_log: null,
        });
        continue;
      }

      const coverageRow = await findOrCreateCoverage(
        tx,
        category.id,
        state.district.code,
        state.district.regencyCode,
      );
      if (!coverageRow) {
        throw new Error("Gagal menyiapkan coverage.");
      }

      const payload = JSON.stringify({
        query: category.queryTemplate
          .replaceAll("{kecamatan}", state.district.name)
          .replaceAll("{kabupaten}", state.district.regencyName)
          .replaceAll("{region}", state.district.name),
        lang: "id",
        depth: 1,
      });
      const job = await createJob(tx, {
        type: "scrape",
        coverageId: coverageRow.id,
        payloadJson: payload,
        requestedBy: userId,
        priority: 0,
      });

      if (!job) {
        const concurrentJob = await findActiveJobForCoverage(tx, coverageRow.id);
        if (!concurrentJob) {
          throw new Error("Gagal membuat job.");
        }
        await addJobWatcher(tx, concurrentJob.id, userId);
        items.push({
          region_code: state.district.code,
          status: concurrentJob.status as "queued" | "running",
          job: {
            id: concurrentJob.id,
            type: concurrentJob.type,
            status: concurrentJob.status,
          },
          usage_log: null,
        });
        continue;
      }

      await createUsageLog(tx, {
        userId,
        kind: "data_request",
        amount: 1,
        period,
        refJobId: job.id,
      });
      await addJobWatcher(tx, job.id, userId);
      items.push({
        region_code: state.district.code,
        status: "queued",
        job: { id: job.id, type: "scrape", status: "queued" },
        usage_log: {
          user_id: userId,
          kind: "data_request",
          amount: 1,
          period,
          ref_job_id: job.id,
        },
      });
    }

    return { ok: true as const, items, level, category_id: category.id };
  });

  return result;
}
