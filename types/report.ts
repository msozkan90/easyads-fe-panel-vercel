export type User = {
  id: string;
  email: string;
};

export type LoginResponse = {
  token: string;
  user: User;
};

export type ReportFilters = {
  from?: string;
  to?: string;
  listingId?: string;
  minRoas?: string;
  maxRoas?: string;
  minSpend?: string;
  maxSpend?: string;
  adEnabled?: string;
};

export type MetricPoint = {
  date?: string;
  bucketStart?: string;
  listingId?: string;
  spend: number;
  revenue: number;
  orders: number;
  clicks: number;
  samples: number;
  roas: number;
  conversionRate: number;
  roasDelta?: number;
};

export type ListingMetric = {
  listingId: string;
  listing: string;
  image: string;
  adEnabled: boolean;
  currentRoas: number;
  currentSpend: number;
  spend: number;
  revenue: number;
  orders: number;
  clicks: number;
  samples: number;
  roas: number;
  conversionRate: number;
  roasDelta: number;
  firstCapturedAt: string;
  lastCapturedAt: string;
};

export type ListingHistoryRow = {
  id: string;
  listingId: string;
  listing: string;
  image: string;
  capturedAt: string;
  previousCapturedAt: string | null;
  roas: number;
  spend: number;
  revenue: number;
  orders: number;
  clickRate: number;
  clicks: number;
  adEnabled: boolean;
  sourceUrl: string;
  deltas: {
    roas: number | null;
    spend: number | null;
    revenue: number | null;
    orders: number | null;
    clickRate: number | null;
    clicks: number | null;
    adEnabledChanged: boolean;
  };
};

export type CurrentListing = {
  id: string;
  listingId: string;
  listing: string;
  image: string;
  roas: number;
  spend: number;
  revenue: number;
  orders: number;
  clickRate: number;
  clicks: number;
  adEnabled: boolean;
  sourceUrl: string;
  updatedAt: string;
};

export type EtsyReport = {
  filters: {
    from: string;
    to: string;
    listingId: string | null;
    minRoas: number | null;
    maxRoas: number | null;
    minSpend: number | null;
    maxSpend: number | null;
    adEnabled: boolean | null;
    frequencyMinutes?: number;
    limit: number;
  };
  settings: {
    selectedRule: "daily_roas" | "hourly_roas";
    roasLimit: number;
    spendLimit: number;
    controlFrequencyMinutes: number;
  };
  overview: {
    spend: number;
    revenue: number;
    orders: number;
    clicks: number;
    samples: number;
    roas: number;
    conversionRate: number;
    listingCount: number;
    currentListingCount: number;
    activeListings: number;
    inactiveListings: number;
    belowRoasLimitCount: number;
    spendLimitedListingCount: number;
    truncated: boolean;
    totalHistoryRows: number;
    returnedHistoryRows: number;
  };
  currentListings: CurrentListing[];
  listings: ListingMetric[];
  history: ListingHistoryRow[];
  daily: MetricPoint[];
  frequency: MetricPoint[];
  dailyByListing: MetricPoint[];
};
