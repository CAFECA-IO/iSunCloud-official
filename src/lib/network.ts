import type { ICountryDefinition } from '@/constants/countries';

export interface IResources {
  flops: number; // TFLOPS
  storage: number; // TB
  ram: number; // GB
}

export interface IRegion extends ICountryDefinition, IResources {
  count: number;
}

export interface INetworkSummary {
  total_nodes: number;
  simulated: number;
  unlocated: number;
  stats: IResources;
  countries: IRegion[];
}
