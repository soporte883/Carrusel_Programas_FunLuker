import type { SweetAlertIcon } from "sweetalert2";

function themeColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    background: styles.getPropertyValue("--surface").trim(),
    color: styles.getPropertyValue("--ink").trim(),
    confirmButtonColor: styles.getPropertyValue("--brand").trim(),
  };
}

export async function confirmAction(
  title: string,
  text: string,
  confirmButtonText: string,
): Promise<boolean> {
  const { default: Swal } = await import("sweetalert2");
  const result = await Swal.fire({
    ...themeColors(),
    title,
    text,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText: "Cancelar",
    reverseButtons: true,
    focusCancel: true,
  });
  return result.isConfirmed;
}

export function showAlert(title: string, text: string, icon: SweetAlertIcon = "info"): Promise<void> {
  return import("sweetalert2").then(({ default: Swal }) =>
    Swal.fire({
      ...themeColors(),
      title,
      text,
      icon,
      confirmButtonText: "Entendido",
    }).then(() => undefined),
  );
}

export function showToast(title: string, icon: SweetAlertIcon = "success"): void {
  const colors = themeColors();
  void import("sweetalert2").then(({ default: Swal }) =>
    Swal.mixin({
      toast: true,
      position: "top-end",
      showConfirmButton: false,
      timer: 2800,
      timerProgressBar: true,
      background: colors.background,
      color: colors.color,
    }).fire({ title, icon }),
  );
}
