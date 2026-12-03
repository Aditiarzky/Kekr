import { useUsersList } from "../features/users/hooks/useUsers";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout";

export function UsersPage() {
  const { users, isLoading, isError } = useUsersList();
  return (
    <DashboardLayout pageTitle="Pengguna">
      {isLoading && <div>Loading...</div>}
      {isError && <div>Error loading users.</div>}
      {users.map((user, index) => (
        <div key={index}>{user.name}</div>
      ))}
    </DashboardLayout>
  );
}
