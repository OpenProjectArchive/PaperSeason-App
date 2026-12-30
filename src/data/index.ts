import conferenceData from './conferences.json';
import catalogData from './workshop-catalog.json';
import changeData from './changes.json';
import stageData from './stages.json';
import labelData from './labels.json';
import syncData from './sync-status.json';
import type { Labels, Stage } from '../lib/model';
import type { RawDataset } from '../lib/dataset';

// The copy that ships with the app. useDataset replaces it with newer published data.
export const bundled = { conferences: conferenceData, catalog: catalogData, changes: changeData, lastRun: syncData.last_run } as unknown as RawDataset;
export const stages = stageData as Stage[];
export const labels = labelData as Labels;
