import { useApp } from "@context/AppContext";
import { useAuth } from "@context/AuthContext";
import { useConfirm } from "@context/ConfirmationContext";

/** Asks first, saves any edit still waiting to be written, then signs out. */
export function useSignOut() {
  const { logout } = useAuth();
  const { flushSave } = useApp();
  const { confirm } = useConfirm();
  return async () => {
    const ok = await confirm({
      title: "Sign out?",
      message: "Your progress is saved to the cloud. You can sign back in any time.",
      confirmText: "Sign out",
    });
    if (!ok) return;
    await flushSave();
    await logout();
  };
}
