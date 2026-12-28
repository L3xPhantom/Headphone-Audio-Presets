export interface ToastData {
  id: number;
  message: string;
  action?: { label: string; run(): void };
}

export type ShowToast = (message: string, action?: ToastData['action']) => void;
