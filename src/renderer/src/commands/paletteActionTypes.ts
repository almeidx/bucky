export interface PaletteAction {
  current?: boolean;
  keywords?: readonly string[];
  value: string;
  label: string;
  metadata?: string;
  pending?: boolean;
}
