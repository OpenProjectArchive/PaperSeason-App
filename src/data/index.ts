import conferenceData from './conferences.json';
import stageData from './stages.json';
import labelData from './labels.json';
import syncData from './sync-status.json';
import { makeEvents, type Venue, type Stage, type Labels } from '../lib/model';

export const venues = conferenceData as Venue[];
export const stages = stageData as Stage[];
export const labels = labelData as Labels;
export const events = makeEvents(venues, stages);
export const lastUpdated = syncData.last_run;
