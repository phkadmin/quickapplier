import { ATS_TYPE } from "../models.js";
import { GreenhouseAdapter } from "./greenhouseAdapter.js";
import { LeverAdapter } from "./leverAdapter.js";
import { WorkdayAdapter } from "./workdayAdapter.js";

const adapters = [WorkdayAdapter, GreenhouseAdapter, LeverAdapter];

export function getAdapterByAtsType(atsType) {
  switch (atsType) {
    case ATS_TYPE.WORKDAY:
      return WorkdayAdapter;
    case ATS_TYPE.GREENHOUSE:
      return GreenhouseAdapter;
    case ATS_TYPE.LEVER:
      return LeverAdapter;
    default:
      return null;
  }
}

export function detectAdapterByUrl(url) {
  return adapters.find((adapter) => adapter.detect(url)) || null;
}
