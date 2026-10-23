export interface ExternalCrashFrame {
  file: string;
  line: string;
  method: string;
  isApplication: boolean;
}

export interface ExternalCrash {
  type: string;
  message: string;
  frames: ExternalCrashFrame[];
  rawStackTrace: string | null;
  fatal: boolean;
  clusterId: string | null;
  processWillTerminate: boolean;
  threadName: string | null;
}
