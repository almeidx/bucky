export interface PaletteAction {
  current?: boolean;
  disabledReason?: string;
  keywords?: readonly string[];
  value: string;
  label: string;
  metadata?: string;
  pending?: boolean;
}
