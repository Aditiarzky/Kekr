# Panduan UI dan Struktur Frontend

Dokumen ini menjadi acuan saat membuat atau mengubah UI di `apps/app/src/react-app`. Tujuannya menjaga tampilan tetap konsisten, mudah dirawat, responsif, dan sesuai karakter UMKM Digital Radar.

## Prinsip visual

### Sharp corners adalah standar

Gunakan bentuk bersudut tegas untuk semua elemen UI: panel, kartu, tombol, input, menu, popover, sheet, badge, dan avatar.

- Gunakan `rounded-none`; jangan menambahkan `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-full`, atau radius buatan sendiri.
- Saat memakai primitive shadcn yang memiliki radius bawaan, override radius-nya agar tetap persegi. Jangan menganggap style bawaan library sudah sesuai.
- Jangan memakai badge berbentuk pil atau avatar lingkaran. Buat penekanan visual melalui border, warna, ukuran, dan tipografi.
- Jangan memakai shadow atau border dekoratif berlebihan untuk menggantikan radius; utamakan hierarki yang jelas dan permukaan yang tenang.

### Warna dan tema

- Gunakan token Radar dan token shadcn yang sudah dipetakan di `styles/globals.css`, seperti `bg-radar-canvas`, `bg-radar-surface`, `text-radar-ink`, `text-radar-muted`, dan `border-radar-border`.
- Jangan menambahkan warna hex/warna arbitrer jika token yang ada sudah mencukupi. Jika warna baru memang dibutuhkan, definisikan sebagai token dan sediakan pasangan light/dark.
- Pastikan setiap perubahan dapat dibaca di tema terang maupun gelap. Jangan menggunakan opacity atau warna teks yang membuat informasi penting kehilangan kontras.
- Pakai token tipografi yang tersedia, seperti `font-sans` dan `font-heading`; hindari menetapkan font-family langsung pada komponen.

### Spasi dan hierarki

- Jaga jarak antarelemen konsisten dan hindari padding besar yang membuat konten terasa renggang tanpa alasan.
- Buat hierarki dengan ukuran dan ketebalan teks yang proporsional. Hindari heading berlebihan, tracking dekoratif yang terlalu lebar, serta teks kecil yang sulit dibaca.
- Kelompokkan informasi yang berhubungan. Hindari menumpuk banyak kartu di dalam kartu lain atau membagi konten dengan garis yang tidak menambah kejelasan.
- Untuk angka, statistik, dan status, prioritaskan keterbacaan dan perbandingan cepat daripada dekorasi.

## Struktur folder

```text
apps/app/src/react-app/
├─ app/                  # Provider dan komposisi root aplikasi
├─ components/
│  ├─ ui/                # Primitive UI bersama (shadcn dan penyesuaiannya)
│  └─ ...                # Komponen lintas fitur/layout
├─ features/
│  └─ <feature>/
│     ├─ components/     # Komponen yang hanya dimiliki fitur ini
│     ├─ hooks/          # Query, state, dan perilaku fitur
│     ├─ services/       # Komunikasi API fitur
│     ├─ types/          # Tipe khusus fitur
│     ├─ utils/          # Formatter/helper khusus fitur
│     └─ context/        # Opsional: context khusus fitur
├─ hooks/                # Hook browser/UI lintas fitur
├─ lib/                  # Utilitas dan konfigurasi frontend bersama
├─ pages/                # Komposisi tingkat route
├─ routes/               # Pemetaan URL dan guard route
├─ styles/               # Token dan stylesheet global
└─ main.tsx              # Bootstrap React
```

Folder dalam `features/<feature>/` dibuat sesuai kebutuhan; jangan membuat folder kosong hanya agar semua fitur tampak sama.

### Tanggung jawab tiap lapisan

- `pages/`: menghubungkan layout, hook, dan komponen fitur untuk satu route. Hindari menaruh detail UI besar atau request API langsung di page.
- `features/<feature>/components/`: tempat komponen yang hanya relevan bagi satu fitur. Pisahkan komponen dari page saat komponen punya tanggung jawab visual/aksi yang jelas atau perlu digunakan kembali dalam fitur itu.
- `features/<feature>/hooks/`: mengelola query, mutation, dan state perilaku fitur; gunakan service untuk request jaringan.
- `features/<feature>/services/`: menangani request API dan transformasi respons yang memang menjadi tanggung jawab service.
- `features/<feature>/types/` dan `utils/`: tipe serta helper yang ruang lingkupnya khusus fitur.
- `components/ui/`: primitive interaksi yang dipakai lintas fitur. Sesuaikan primitive yang sudah ada sebelum membuat versi baru.
- `components/`: komponen komposit yang benar-benar dipakai lintas fitur atau oleh shell aplikasi. Jangan memindahkan komponen ke sini hanya untuk membuat file feature lebih pendek.
- `hooks/` dan `lib/`: hanya untuk kode yang memang lintas fitur. Helper satu fitur tetap berada di dalam fitur tersebut.

Jaga arah dependensi: page dan komponen fitur boleh memakai hook, service, tipe, serta primitive bersama; primitive bersama tidak boleh bergantung pada fitur tertentu. Jangan menyimpan dua implementasi berbeda untuk komponen yang sama—tentukan satu lokasi sumber kebenaran.

### Penamaan

- Komponen React dan page memakai `PascalCase`, misalnya `UserDetailPanel.tsx` dan `UsersPage.tsx`.
- Hook diawali `use`, misalnya `useUsers.ts`.
- Service API memakai pola `*.api.ts`; tipe dan utilitas mengikuti pola file di fitur yang sama.
- Pertahankan ekstensi import dan gaya penamaan yang sudah digunakan di folder terkait.

## Komponen dan interaksi

- Gunakan primitive dari `components/ui/` untuk button, input, sidebar, popover, sheet, tooltip, dan kebutuhan serupa. Jangan membangun ulang primitive interaktif tanpa alasan yang kuat.
- Gunakan `react-icons` dengan Tabler Icons (`react-icons/tb`) untuk ikon agar gaya ikon konsisten. Hindari ikon buatan manual atau mencampur pustaka ikon.
- Untuk menu pilihan dan konten kontekstual, gunakan Popover atau primitive yang sesuai bila interaksinya memerlukannya; jangan memakai dropdown native hanya karena lebih cepat jika tampilannya tidak konsisten.
- Sediakan state loading, kosong, error, disabled, dan sukses bila relevan. Jangan menampilkan data contoh seolah-olah data nyata.
- Aksi penting harus memiliki label yang jelas, state focus yang terlihat, serta target sentuh yang nyaman pada layar kecil.
- Pastikan interaksi dapat digunakan dengan keyboard dan memiliki nama aksesibel; jangan mengandalkan warna atau ikon saja untuk menyampaikan status.

## Responsif dan gerak

- Rancang dari layar kecil terlebih dahulu, lalu perluas layout untuk tablet dan desktop.
- Pastikan teks panjang, angka, filter, dan tombol tidak bertumpuk atau menyebabkan overflow horizontal.
- Susun ulang aksi pada mobile agar tetap mudah dijangkau. Untuk detail yang menggantikan panel desktop, gunakan pola Sheet yang sudah tersedia bila sesuai konteks.
- Animasi hanya membantu memahami perubahan state; hormati `prefers-reduced-motion` dan jangan mengandalkan animasi untuk menyampaikan informasi.

## Checklist sebelum UI dianggap selesai

- [ ] Komponen mengikuti sharp corners; tidak ada radius atau badge berbentuk pil yang ditambahkan.
- [ ] Warna menggunakan token dan telah diperiksa pada tema terang serta gelap.
- [ ] Layout tetap terbaca dan tidak overflow pada mobile.
- [ ] State loading, kosong, dan error ditangani sesuai kebutuhan.
- [ ] Primitive bersama digunakan kembali tanpa membuat implementasi duplikat.
- [ ] Struktur file mengikuti tanggung jawab fitur dan lintas fitur di atas.
- [ ] Fokus keyboard, label aksesibel, dan target sentuh tetap memadai.
