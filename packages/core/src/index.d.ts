export const RECALL_SCHEMA_URI: string;
export const RECALL_SCHEMA_VERSION: string;
export const CONTROL_TYPES: readonly ["knob", "switch", "toggle"];
export const RACK_FORMATS: readonly ["19-inch", "500-series", "desktop", "tape-deck"];
export const KNOB_SIZES: readonly ["sm", "md", "lg"];
export const DISPLAY_MODES: readonly ["value", "clock", "both"];
export const TOGGLE_STYLES: readonly ["pushbutton", "toggle", "lever"];
export const DEFAULT_START_ANGLE: number;
export const DEFAULT_END_ANGLE: number;

export type ControlType = "knob" | "switch" | "toggle";
export type RackFormat = "19-inch" | "500-series" | "desktop" | "tape-deck";
export type KnobSize = "sm" | "md" | "lg";
export type DisplayMode = "value" | "clock" | "both";
export type ToggleStyle = "pushbutton" | "toggle" | "lever";

export interface SwitchOption {
  value: string;
  label?: string;
}

export interface HardwareSection {
  id: string;
  label: string;
  x: number;
  width: number;
}

export interface HardwareControlBase {
  id: string;
  label: string;
  type: ControlType;
  section?: string;
  x: number;
  y: number;
  size?: KnobSize;
  startAngle?: number;
  endAngle?: number;
  unit?: string;
}

export interface KnobControl extends HardwareControlBase {
  type: "knob";
  min: number;
  max: number;
  step: number;
  default: number;
  bipolar?: boolean;
  displayMode?: DisplayMode;
}

export interface SwitchControl extends HardwareControlBase {
  type: "switch";
  options: Array<string | SwitchOption>;
  default: string;
}

export interface ToggleControl extends HardwareControlBase {
  type: "toggle";
  states: string[];
  default: string;
  style?: ToggleStyle;
}

export type HardwareControl = KnobControl | SwitchControl | ToggleControl;

export interface HardwareDefinition {
  id: string;
  name: string;
  shortName: string;
  category: string;
  format: RackFormat;
  rackUnits: number;
  width: number;
  height: number;
  description?: string;
  sections?: HardwareSection[];
  controls: HardwareControl[];
}

export interface RackUnitInstance {
  instanceId: string;
  hardwareId: string;
  instanceLabel: string;
  slot: string;
  bypassed: boolean;
  grMeter: string;
  notes: string;
  values: Record<string, number | string>;
  customHardware?: HardwareDefinition;
}

export interface RecallSessionMetadata {
  project: string;
  song: string;
  artist: string;
  engineer: string;
  studio: string;
  revision: string;
  date: string;
  sampleRate: string;
  bpm: string;
  signalChainNotes: string;
}

export interface RecallSheetDocument {
  $schema: string;
  schemaVersion: string;
  session: RecallSessionMetadata;
  rack: RackUnitInstance[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface SheetValidationResult extends ValidationResult {
  warnings: string[];
}

export interface ControlDiffEntry {
  controlId: string;
  label: string;
  type: ControlType;
  beforeRaw: number | string | undefined;
  afterRaw: number | string | undefined;
  beforeFormatted: string;
  afterFormatted: string;
  beforeClock: string | null;
  afterClock: string | null;
  angleBefore: number | null;
  angleAfter: number | null;
  delta: number | null;
  deltaText: string;
}

export interface MetaDiffEntry {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface UnitDiffEntry {
  instanceId: string;
  hardwareId: string;
  unitName: string;
  slot: string;
  reordered: boolean;
  metaChanges: MetaDiffEntry[];
  controlChanges: ControlDiffEntry[];
}

export interface UnitSummaryRef {
  instanceId: string;
  hardwareId: string;
  unitName: string;
  slot: string;
}

export interface RecallDiffResult {
  beforeRevision: string;
  afterRevision: string;
  beforeDate: string;
  afterDate: string;
  sessionChanges: MetaDiffEntry[];
  addedUnits: UnitSummaryRef[];
  removedUnits: UnitSummaryRef[];
  unitChanges: UnitDiffEntry[];
  summary: {
    hasChanges: boolean;
    totalSessionChanges: number;
    totalAddedUnits: number;
    totalRemovedUnits: number;
    totalModifiedUnits: number;
    totalChangedControls: number;
  };
}

export interface BuiltInPreset {
  id: string;
  name: string;
  description: string;
  create: () => RecallSheetDocument;
}

export type HardwareRegistry = Map<string, HardwareDefinition> | Record<string, HardwareDefinition>;

export function clamp(value: number, min: number, max: number): number;
export function snapKnobValue(value: number, control: KnobControl): number;
export function angleToClockFace(angleDeg: number): string;
export function controlValueToAngle(control: HardwareControl, value: number | string): number;
export function getOptionValue(opt: string | SwitchOption): string;
export function getOptionLabel(opt: string | SwitchOption): string;
export function formatNumericValue(num: number, control: KnobControl): string;
export function formatControlValue(
  control: HardwareControl,
  value: number | string | undefined,
  options?: { compact?: boolean }
): string;
export function createDefaultValues(hardwareDef: HardwareDefinition): Record<string, number | string>;
export function createRackUnitInstance(
  hardwareDef: HardwareDefinition,
  overrides?: Partial<RackUnitInstance>
): RackUnitInstance;
export function createRecallSheet(
  sessionOverrides?: Partial<RecallSessionMetadata>,
  rack?: RackUnitInstance[]
): RecallSheetDocument;

export function validateHardwareDefinition(def: unknown): ValidationResult;
export function validateRecallSheet(doc: unknown, hardwareRegistry?: HardwareRegistry): SheetValidationResult;
export function serializeRecallJson(sheet: RecallSheetDocument): string;
export function parseRecallJson(
  jsonText: string,
  hardwareRegistry?: HardwareRegistry
): { sheet: RecallSheetDocument; warnings: string[] };

export const HARDWARE_LIBRARY: readonly HardwareDefinition[];
export const HARDWARE_BY_ID: Readonly<Record<string, HardwareDefinition>>;
export function getHardwareDefinition(id: string): HardwareDefinition | null;
export function listHardwareDefinitions(): HardwareDefinition[];

export const BUILT_IN_PRESETS: readonly BuiltInPreset[];
export function createHybridMixBusPreset(): RecallSheetDocument;
export function createHybridMixBusRev2Preset(): RecallSheetDocument;
export function createTrackingChainPreset(): RecallSheetDocument;
export function createPresetSheet(presetId: string): RecallSheetDocument | null;

export function diffRecallSheets(
  beforeSheet: RecallSheetDocument,
  afterSheet: RecallSheetDocument,
  hardwareRegistry?: HardwareRegistry
): RecallDiffResult;
export function formatDiffText(diff: RecallDiffResult): string;
export function formatDiffMarkdown(diff: RecallDiffResult): string;

export function escapeXml(str: unknown): string;
export function renderUnitSvg(
  unit: RackUnitInstance,
  hardwareDef: HardwareDefinition,
  options?: {
    theme?: "print" | "dark";
    standalone?: boolean;
    offsetY?: number;
    changedControls?: Set<string>;
  }
): { svg: string; width: number; height: number };
export function renderRecallSheetSvg(
  sheet: RecallSheetDocument,
  hardwareRegistry?: HardwareRegistry,
  options?: {
    theme?: "print" | "dark";
    changedControlMap?: Map<string, Set<string>>;
  }
): string;

export function formatRecallMarkdown(sheet: RecallSheetDocument, hardwareRegistry?: HardwareRegistry): string;
export function formatRecallText(sheet: RecallSheetDocument, hardwareRegistry?: HardwareRegistry): string;
