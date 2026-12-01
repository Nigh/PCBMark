export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };
export type Direction = 'Top' | 'Bottom' | 'Left' | 'Right';
export type TextPadding = { top: number; right: number; bottom: number; left: number };
export type Kind = 'Text' | 'Pinout' | 'Group' | 'Callout' | 'Number';
export type Base = { id: string; kind: Kind; x: number; y: number; text: string; size: number; nameSize?: number; pinSize?: number; bold?: boolean; color: string; fill: string; stroke: string; direction?: Direction; rect?: Rect; pins?: string[]; style?: string; series?: string; anchor?: Point; label?: Point; offset?: number; reverse?: boolean; pinStyle?: 'plain' | 'boxes' | 'dividers'; textBackground?: string; textPadding?: TextPadding; outlineMode?: 'none' | 'stroke' | 'glow'; outlineColor?: string; outlineWidth?: number; textOutlineMode?: 'none' | 'stroke' | 'glow'; textOutlineColor?: string; textOutlineWidth?: number; lineOutlineMode?: 'none' | 'stroke' | 'glow'; lineOutlineColor?: string; lineOutlineWidth?: number };
export type BoardProject = { schemaVersion: 1; name: string; image: Blob | null; imageName: string; width: number; height: number; annotations: Base[] };
