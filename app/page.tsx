"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  Brush,
  CartesianGrid,
  Legend,
  Line,
  LineChart as RechartsLineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { getReport, login } from "@/lib/api";
import type { EtsyReport, ListingHistoryRow, ListingMetric, MetricPoint, ReportFilters, User } from "@/types/report";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

type SortDirection = "asc" | "desc";
type ListingSortKey = "listing" | "adEnabled" | "spend" | "revenue" | "roas" | "roasDelta" | "orders" | "clicks" | "lastCapturedAt";
type HistorySortKey =
  | "capturedAt"
  | "previousCapturedAt"
  | "roas"
  | "roasDelta"
  | "spend"
  | "spendDelta"
  | "revenue"
  | "revenueDelta"
  | "orders"
  | "ordersDelta"
  | "clicks"
  | "clicksDelta"
  | "adEnabled";

type SortState<T extends string> = {
  key: T;
  direction: SortDirection;
};

type ChartSeries = {
  key: string;
  label: string;
  color: string;
  formatter?: (value: number) => string;
  yAxisId?: "left" | "right";
};

type ChartPoint = Record<string, unknown>;

const APP_TIME_ZONE = "America/Chicago";

const defaultFilters = (): ReportFilters => {
  const to = new Date();
  const parts = getChicagoDateTimeParts(to);
  return {
    from: `${parts.year}-${parts.month}-${parts.day}T00:00`,
    to: toDatetimeLocal(to),
    adEnabled: ""
  };
};

function toDatetimeLocal(date: Date) {
  const parts = getChicagoDateTimeParts(date);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function getChicagoDateTimeParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value])) as Record<
    "year" | "month" | "day" | "hour" | "minute",
    string
  >;
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2
  }).format(value || 0);
}

function formatNumber(value: number | null | undefined, digits = 2) {
  if (value === null || value === undefined) return "-";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits
  }).format(value || 0);
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: APP_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function axisLabel(value: string | undefined) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-");
    return `${day}.${month}.${year}`;
  }
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: APP_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function deltaClass(value: number | null | undefined) {
  if (value === null || value === undefined || value === 0) return "delta neutral";
  return value > 0 ? "delta positive" : "delta negative";
}

function sortIndicator<T extends string>(sort: SortState<T>, key: T) {
  if (sort.key !== key) return "↕";
  return sort.direction === "asc" ? "↑" : "↓";
}

function compareValues(left: unknown, right: unknown, direction: SortDirection) {
  const modifier = direction === "asc" ? 1 : -1;

  if (left === null || left === undefined) return 1;
  if (right === null || right === undefined) return -1;

  if (typeof left === "number" && typeof right === "number") {
    return (left - right) * modifier;
  }

  if (typeof left === "boolean" && typeof right === "boolean") {
    return (Number(left) - Number(right)) * modifier;
  }

  const leftDate = typeof left === "string" ? Date.parse(left) : Number.NaN;
  const rightDate = typeof right === "string" ? Date.parse(right) : Number.NaN;
  if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) {
    return (leftDate - rightDate) * modifier;
  }

  return String(left).localeCompare(String(right), "tr") * modifier;
}

function DeltaValue({
  value,
  formatter = (next) => formatNumber(next, 2)
}: {
  value: number | null | undefined;
  formatter?: (value: number) => string;
}) {
  const prefix = value !== null && value !== undefined && value > 0 ? "+" : "";
  return <span className={deltaClass(value)}>{value === null || value === undefined ? "-" : `${prefix}${formatter(value)}`}</span>;
}

function Pagination({
  page,
  pageCount,
  onPageChange
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="pagination">
      <button className="iconButton" type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Önceki sayfa">
        ‹
      </button>
      <span>
        {page} / {Math.max(pageCount, 1)}
      </span>
      <button
        className="iconButton"
        type="button"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
        aria-label="Sonraki sayfa"
      >
        ›
      </button>
    </div>
  );
}

function PageSizeSelect({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <label className="pageSize">
      Per page
      <select value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {PAGE_SIZE_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function SortButton<T extends string>({
  label,
  sortKey,
  sort,
  onSort
}: {
  label: string;
  sortKey: T;
  sort: SortState<T>;
  onSort: (key: T) => void;
}) {
  return (
    <button className="sortButton" type="button" onClick={() => onSort(sortKey)}>
      <span>{label}</span>
      <span>{sortIndicator(sort, sortKey)}</span>
    </button>
  );
}

function chartValueFormatter(value: unknown, formatter?: (value: number) => string) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "-";
  return formatter ? formatter(numeric) : formatNumber(numeric, 4);
}

function tooltipLabel(value: unknown) {
  return axisLabel(String(value || ""));
}

function sanitizeChartPoints(points: ChartPoint[], series: ChartSeries[], xKey: string) {
  return points
    .filter((point) => point && point[xKey])
    .map((point) => {
      const nextPoint: ChartPoint = { ...point };
      for (const item of series) {
        const value = Number(point[item.key]);
        nextPoint[item.key] = Number.isFinite(value) ? value : null;
      }
      return nextPoint;
    });
}

function ProfessionalLineChart({
  title,
  subtitle,
  points,
  series,
  xKey,
  height = 340
}: {
  title: string;
  subtitle?: string;
  points: ChartPoint[];
  series: ChartSeries[];
  xKey: string;
  height?: number;
}) {
  const hasRightAxis = series.some((item) => item.yAxisId === "right");
  const leftSeries = series.find((item) => item.yAxisId !== "right") || series[0];
  const rightSeries = series.find((item) => item.yAxisId === "right");
  const chartPoints = useMemo(() => sanitizeChartPoints(points, series, xKey), [points, series, xKey]);
  const brushStartIndex = chartPoints.length > 48 ? chartPoints.length - 48 : 0;

  return (
    <section className="panel chartPanel">
      <div className="panelHeader">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <span>{chartPoints.length} nokta</span>
      </div>
      {chartPoints.length ? (
        <div className="rechartsShell" style={{ height }}>
          <ResponsiveContainer width="100%" height={height - 16} minWidth={320} minHeight={280} debounce={80}>
            <RechartsLineChart data={chartPoints} margin={{ top: 18, right: hasRightAxis ? 28 : 18, bottom: 10, left: 12 }}>
              <CartesianGrid stroke="#e6ebf2" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey={xKey}
                tickFormatter={(value) => axisLabel(String(value))}
                tick={{ fill: "#667085", fontSize: 11, fontWeight: 700 }}
                tickLine={false}
                axisLine={{ stroke: "#c8d2df" }}
                minTickGap={28}
                height={48}
              />
              <YAxis
                yAxisId="left"
                tickFormatter={(value) => chartValueFormatter(value, leftSeries?.formatter)}
                tick={{ fill: "#667085", fontSize: 11, fontWeight: 700 }}
                tickLine={false}
                axisLine={{ stroke: "#c8d2df" }}
                width={72}
                domain={["auto", "auto"]}
                label={{ value: leftSeries?.label || "Value", angle: -90, position: "insideLeft", fill: "#667085", fontSize: 12, fontWeight: 700 }}
              />
              {hasRightAxis ? (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tickFormatter={(value) => chartValueFormatter(value, rightSeries?.formatter)}
                  tick={{ fill: "#667085", fontSize: 11, fontWeight: 700 }}
                  tickLine={false}
                  axisLine={{ stroke: "#c8d2df" }}
                  width={78}
                  domain={["auto", "auto"]}
                  label={{ value: rightSeries?.label || "Value", angle: 90, position: "insideRight", fill: "#667085", fontSize: 12, fontWeight: 700 }}
                />
              ) : null}
              <Tooltip
                cursor={{ stroke: "#94a3b8", strokeWidth: 1, strokeDasharray: "4 4" }}
                labelFormatter={tooltipLabel}
                formatter={(value, name) => {
                  const item = series.find((next) => next.label === name || next.key === name);
                  return [chartValueFormatter(value, item?.formatter), item?.label || String(name)];
                }}
                contentStyle={{
                  border: "1px solid #d9e0ea",
                  borderRadius: 8,
                  boxShadow: "0 16px 36px rgba(15, 23, 42, 0.14)",
                  fontSize: 12
                }}
              />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: 10, fontSize: 12, fontWeight: 700 }}
              />
              <ReferenceLine yAxisId="left" y={0} stroke="#c8d2df" strokeDasharray="4 4" />
              {series.map((item) => (
                <Line
                  activeDot={{ r: 6, strokeWidth: 2 }}
                  connectNulls
                  dataKey={item.key}
                  dot={chartPoints.length <= 40 ? { r: 2.5, strokeWidth: 1 } : false}
                  isAnimationActive={false}
                  key={item.key}
                  name={item.label}
                  stroke={item.color}
                  strokeWidth={2.6}
                  type="monotone"
                  yAxisId={item.yAxisId || "left"}
                />
              ))}
              <Brush
                dataKey={xKey}
                height={30}
                startIndex={brushStartIndex}
                stroke="#0f766e"
                travellerWidth={10}
                tickFormatter={(value) => axisLabel(String(value))}
                fill="#f8fafc"
              />
            </RechartsLineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="emptyState">Bu aralıkta grafik verisi yok.</div>
      )}
    </section>
  );
}

function LoginView({ onLogin }: { onLogin: (token: string, user: User) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const result = await login(email, password);
      localStorage.setItem("easyads.token", result.token);
      localStorage.setItem("easyads.user", JSON.stringify(result.user));
      onLogin(result.token, result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="loginShell">
      <form className="loginPanel" onSubmit={submit}>
        <div>
          <p className="eyebrow">EasyAds Reporting</p>
          <h1>Panel girişi</h1>
        </div>
        <label>
          Email
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label>
          Şifre
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        {error ? <p className="errorText">{error}</p> : null}
        <button type="submit" disabled={isLoading}>
          {isLoading ? "Giriş yapılıyor" : "Giriş yap"}
        </button>
      </form>
    </main>
  );
}

export default function Home() {
  const [hasMounted, setHasMounted] = useState(false);
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [filters, setFilters] = useState<ReportFilters>(defaultFilters);
  const [report, setReport] = useState<EtsyReport | null>(null);
  const [selectedListingId, setSelectedListingId] = useState("");
  const [listingSearch, setListingSearch] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [listingPage, setListingPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [listingPageSize, setListingPageSize] = useState(10);
  const [historyPageSize, setHistoryPageSize] = useState(25);
  const [listingSort, setListingSort] = useState<SortState<ListingSortKey>>({ key: "lastCapturedAt", direction: "desc" });
  const [historySort, setHistorySort] = useState<SortState<HistorySortKey>>({ key: "capturedAt", direction: "desc" });
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const savedToken = localStorage.getItem("easyads.token") || "";
    const savedUser = localStorage.getItem("easyads.user");
    setToken(savedToken);
    setUser(savedUser ? (JSON.parse(savedUser) as User) : null);
    setHasMounted(true);
  }, []);

  const loadReport = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError("");

    try {
      const data = await getReport(token, filters);
      const normalizedData = {
        ...data,
        listings: Array.isArray(data.listings) ? data.listings : [],
        history: Array.isArray(data.history) ? data.history : [],
        daily: Array.isArray(data.daily) ? data.daily : [],
        frequency: Array.isArray(data.frequency) ? data.frequency : [],
        dailyByListing: Array.isArray(data.dailyByListing) ? data.dailyByListing : [],
        currentListings: Array.isArray(data.currentListings) ? data.currentListings : []
      };
      setReport(normalizedData);
      setListingPage(1);
      setHistoryPage(1);
      setListingSort({ key: "lastCapturedAt", direction: "desc" });
      setHistorySort({ key: "capturedAt", direction: "desc" });
      setSelectedListingId((current) => current || normalizedData.filters.listingId || normalizedData.listings[0]?.listingId || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rapor alınamadı");
    } finally {
      setIsLoading(false);
    }
  }, [filters, token]);

  const filteredListings = useMemo(() => {
    const query = listingSearch.trim().toLowerCase();
    const rows = report?.listings || [];
    if (!query) return rows;
    return rows.filter((item) => `${item.listing} ${item.listingId}`.toLowerCase().includes(query));
  }, [listingSearch, report]);

  const sortedListings = useMemo(() => {
    const valueFor = (item: ListingMetric, key: ListingSortKey) => {
      if (key === "roasDelta") return item.roasDelta;
      return item[key];
    };
    return [...filteredListings].sort((a, b) => compareValues(valueFor(a, listingSort.key), valueFor(b, listingSort.key), listingSort.direction));
  }, [filteredListings, listingSort]);

  const listingPageCount = Math.ceil(sortedListings.length / listingPageSize);
  const pagedListings = sortedListings.slice((listingPage - 1) * listingPageSize, listingPage * listingPageSize);

  const selectedListing = useMemo<ListingMetric | null>(() => {
    if (!report) return null;
    return report.listings.find((item) => item.listingId === selectedListingId) || report.listings[0] || null;
  }, [report, selectedListingId]);

  const selectedHistory = useMemo(() => {
    if (!report || !selectedListing) return [];
    return report.history.filter((item) => item.listingId === selectedListing.listingId);
  }, [report, selectedListing]);

  const filteredHistory = useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    if (!query) return selectedHistory;
    return selectedHistory.filter((item) => `${item.listingId} ${item.capturedAt}`.toLowerCase().includes(query));
  }, [historySearch, selectedHistory]);

  const sortedHistory = useMemo(() => {
    const valueFor = (item: ListingHistoryRow, key: HistorySortKey) => {
      if (key === "roasDelta") return item.deltas.roas;
      if (key === "spendDelta") return item.deltas.spend;
      if (key === "revenueDelta") return item.deltas.revenue;
      if (key === "ordersDelta") return item.deltas.orders;
      if (key === "clicksDelta") return item.deltas.clicks;
      return item[key];
    };
    return [...filteredHistory].sort((a, b) => compareValues(valueFor(a, historySort.key), valueFor(b, historySort.key), historySort.direction));
  }, [filteredHistory, historySort]);

  const historyPageCount = Math.ceil(sortedHistory.length / historyPageSize);
  const pagedHistory = sortedHistory.slice((historyPage - 1) * historyPageSize, historyPage * historyPageSize);

  const selectedHistoryChartRows = useMemo(() => {
    return [...selectedHistory]
      .sort((a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime())
      .map((item) => ({
        ...item,
        roasDelta: item.deltas.roas,
        spendDelta: item.deltas.spend,
        revenueDelta: item.deltas.revenue
      }));
  }, [selectedHistory]);

  const allHistoryChartRows = useMemo(() => {
    return [...(report?.history || [])]
      .sort((a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime())
      .map((item) => ({
        ...item,
        roasDelta: item.deltas.roas,
        spendDelta: item.deltas.spend,
        revenueDelta: item.deltas.revenue
      }));
  }, [report]);

  function updateFilter(key: keyof ReportFilters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function selectListing(listingId: string) {
    setSelectedListingId(listingId);
    updateFilter("listingId", listingId);
    setHistoryPage(1);
  }

  function changeListingSort(key: ListingSortKey) {
    setListingSort((current) => ({
      key,
      direction: current.key === key && current.direction === "desc" ? "asc" : "desc"
    }));
    setListingPage(1);
  }

  function changeHistorySort(key: HistorySortKey) {
    setHistorySort((current) => ({
      key,
      direction: current.key === key && current.direction === "desc" ? "asc" : "desc"
    }));
    setHistoryPage(1);
  }

  function logout() {
    localStorage.removeItem("easyads.token");
    localStorage.removeItem("easyads.user");
    setToken("");
    setUser(null);
    setReport(null);
  }

  if (!hasMounted) {
    return (
      <main className="loginShell">
        <div className="loginPanel">
          <p className="eyebrow">EasyAds Reporting</p>
          <h1>Panel yükleniyor</h1>
        </div>
      </main>
    );
  }

  if (!token) {
    return <LoginView onLogin={(nextToken, nextUser) => (setToken(nextToken), setUser(nextUser))} />;
  }

  return (
    <main className="dashboard">
      <header className="topbar">
        <div>
          <p className="eyebrow">EasyAds Panel</p>
          <h1>Etsy Ads Performance Dashboard</h1>
        </div>
        <div className="accountBox">
          <span>{user?.email || "user"}</span>
          <button className="secondaryButton" type="button" onClick={logout}>
            Çıkış
          </button>
        </div>
      </header>

      <section className="filterPanel">
        <div className="filterGrid">
          <label>
            Başlangıç
            <input type="datetime-local" value={filters.from || ""} onChange={(event) => updateFilter("from", event.target.value)} />
          </label>
          <label>
            Bitiş
            <input type="datetime-local" value={filters.to || ""} onChange={(event) => updateFilter("to", event.target.value)} />
          </label>
          <label>
            Listing ID
            <input value={filters.listingId || ""} onChange={(event) => updateFilter("listingId", event.target.value)} placeholder="Listing ara veya seç" />
          </label>
          <label>
            Min ROAS
            <input inputMode="decimal" value={filters.minRoas || ""} onChange={(event) => updateFilter("minRoas", event.target.value)} />
          </label>
          <label>
            Max ROAS
            <input inputMode="decimal" value={filters.maxRoas || ""} onChange={(event) => updateFilter("maxRoas", event.target.value)} />
          </label>
          <label>
            Min Spend
            <input inputMode="decimal" value={filters.minSpend || ""} onChange={(event) => updateFilter("minSpend", event.target.value)} />
          </label>
          <label>
            Max Spend
            <input inputMode="decimal" value={filters.maxSpend || ""} onChange={(event) => updateFilter("maxSpend", event.target.value)} />
          </label>
          <label>
            Reklam
            <select value={filters.adEnabled || ""} onChange={(event) => updateFilter("adEnabled", event.target.value)}>
              <option value="">Tümü</option>
              <option value="true">Aktif</option>
              <option value="false">Pasif</option>
            </select>
          </label>
        </div>
        <div className="filterActions">
          <button type="button" onClick={loadReport} disabled={isLoading}>
            {isLoading ? "Yükleniyor" : "Raporu getir"}
          </button>
          <button className="secondaryButton" type="button" onClick={() => setFilters(defaultFilters())}>
            Sıfırla
          </button>
        </div>
      </section>

      {error ? <p className="errorText">{error}</p> : null}

      {report ? (
        <>
          <section className="kpiGrid">
            <div className="kpi">
              <span>Toplam Spend</span>
              <strong>{formatMoney(report.overview.spend)}</strong>
            </div>
            <div className="kpi">
              <span>Toplam Revenue</span>
              <strong>{formatMoney(report.overview.revenue)}</strong>
            </div>
            <div className="kpi">
              <span>Ortalama ROAS</span>
              <strong>{formatNumber(report.overview.roas, 4)}</strong>
            </div>
            <div className="kpi">
              <span>History Kayıt</span>
              <strong>{report.overview.returnedHistoryRows}</strong>
            </div>
            <div className="kpi">
              <span>Limit Altı Listing</span>
              <strong>{report.overview.belowRoasLimitCount}</strong>
            </div>
          </section>

          <section className="chartGrid">
            <ProfessionalLineChart
              title="Günlük trend"
              subtitle="Seçili tarih/saat aralığındaki tüm kayıtların günlük özeti. X: gün, sol Y: ROAS, sağ Y: spend"
              points={report.daily as Array<MetricPoint & Record<string, unknown>>}
              xKey="date"
              series={[
                { key: "roas", label: "ROAS", color: "#0f766e" },
                { key: "spend", label: "Spend", color: "#475569", formatter: formatMoney, yAxisId: "right" }
              ]}
            />
            <ProfessionalLineChart
              title="Kayıt zamanı trendi"
              subtitle="Frequency filtresi yok; seçili tarih/saat aralığında gelen tüm history kayıtları kronolojik gösterilir."
              points={allHistoryChartRows}
              xKey="capturedAt"
              series={[
                { key: "roas", label: "ROAS", color: "#2563eb" },
                { key: "spend", label: "Spend", color: "#475569", formatter: formatMoney, yAxisId: "right" }
              ]}
            />
          </section>

          <section className="panel">
            <div className="panelHeader tableHeader">
              <div>
                <h2>Listing performansı</h2>
                <p>Listing adına veya ID’ye göre arayın, satır seçerek periyodik değişimi inceleyin.</p>
              </div>
              <div className="tableTools">
                <input value={listingSearch} onChange={(event) => (setListingSearch(event.target.value), setListingPage(1))} placeholder="Listing ara" />
                <PageSizeSelect
                  value={listingPageSize}
                  onChange={(value) => {
                    setListingPageSize(value);
                    setListingPage(1);
                  }}
                />
                <Pagination page={listingPage} pageCount={listingPageCount} onPageChange={setListingPage} />
              </div>
            </div>
            <div className="tableWrap">
              <table>
                <thead>
                  <tr>
                    <th>
                      <SortButton label="Listing" sortKey="listing" sort={listingSort} onSort={changeListingSort} />
                    </th>
                    <th>
                      <SortButton label="Durum" sortKey="adEnabled" sort={listingSort} onSort={changeListingSort} />
                    </th>
                    <th>
                      <SortButton label="Spend" sortKey="spend" sort={listingSort} onSort={changeListingSort} />
                    </th>
                    <th>
                      <SortButton label="Revenue" sortKey="revenue" sort={listingSort} onSort={changeListingSort} />
                    </th>
                    <th>
                      <SortButton label="ROAS" sortKey="roas" sort={listingSort} onSort={changeListingSort} />
                    </th>
                    <th>
                      <SortButton label="ROAS Değişim" sortKey="roasDelta" sort={listingSort} onSort={changeListingSort} />
                    </th>
                    <th>
                      <SortButton label="Orders" sortKey="orders" sort={listingSort} onSort={changeListingSort} />
                    </th>
                    <th>
                      <SortButton label="Clicks" sortKey="clicks" sort={listingSort} onSort={changeListingSort} />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedListings.map((item) => (
                    <tr
                      className={item.listingId === selectedListing?.listingId ? "selectedRow" : ""}
                      key={item.listingId}
                      onClick={() => selectListing(item.listingId)}
                    >
                      <td>
                        <div className="listingCell">
                          {item.image ? <img src={item.image} alt="" /> : <span className="imageFallback" />}
                          <div>
                            <strong>{item.listing}</strong>
                            <span>{item.listingId}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={item.adEnabled ? "status active" : "status inactive"}>{item.adEnabled ? "Aktif" : "Pasif"}</span>
                      </td>
                      <td>{formatMoney(item.spend)}</td>
                      <td>{formatMoney(item.revenue)}</td>
                      <td>{formatNumber(item.roas, 4)}</td>
                      <td>
                        <DeltaValue value={item.roasDelta} formatter={(value) => formatNumber(value, 4)} />
                      </td>
                      <td>{item.orders}</td>
                      <td>{item.clicks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="detailGrid">
            <section className="panel detailSummary">
              <div className="panelHeader">
                <div>
                  <h2>Seçili listing</h2>
                  <p>{selectedListing?.listingId || "Listing seçilmedi"}</p>
                </div>
              </div>
              {selectedListing ? (
                <div className="listingProfile">
                  {selectedListing.image ? <img src={selectedListing.image} alt="" /> : <span className="imageFallback large" />}
                  <h3>{selectedListing.listing}</h3>
                  <dl>
                    <div>
                      <dt>ROAS</dt>
                      <dd>{formatNumber(selectedListing.roas, 4)}</dd>
                    </div>
                    <div>
                      <dt>Spend</dt>
                      <dd>{formatMoney(selectedListing.spend)}</dd>
                    </div>
                    <div>
                      <dt>Revenue</dt>
                      <dd>{formatMoney(selectedListing.revenue)}</dd>
                    </div>
                    <div>
                      <dt>Kayıt</dt>
                      <dd>{selectedHistory.length}</dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <div className="emptyState">Önce rapor getirin.</div>
              )}
            </section>

            <ProfessionalLineChart
              title="Listing periyodik değişim"
              subtitle="X: kayıt zamanı, sol Y: ROAS, sağ Y: önceki kayda göre ROAS farkı"
              points={selectedHistoryChartRows}
              xKey="capturedAt"
              series={[
                { key: "roas", label: "ROAS", color: "#0f766e" },
                { key: "roasDelta", label: "Δ ROAS", color: "#dc2626", yAxisId: "right" }
              ]}
            />
          </section>

          <section className="panel">
            <div className="panelHeader tableHeader">
              <div>
                <h2>Periyodik history değişimleri</h2>
                <p>Her satırdaki Δ değerleri aynı listingin bir önceki history kaydına göre hesaplanır.</p>
              </div>
              <div className="tableTools">
                <input value={historySearch} onChange={(event) => (setHistorySearch(event.target.value), setHistoryPage(1))} placeholder="History ara" />
                <PageSizeSelect
                  value={historyPageSize}
                  onChange={(value) => {
                    setHistoryPageSize(value);
                    setHistoryPage(1);
                  }}
                />
                <Pagination page={historyPage} pageCount={historyPageCount} onPageChange={setHistoryPage} />
              </div>
            </div>
            <div className="tableWrap">
              <table>
                <thead>
                  <tr>
                    <th>
                      <SortButton label="Zaman" sortKey="capturedAt" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Önceki" sortKey="previousCapturedAt" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="ROAS" sortKey="roas" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Δ ROAS" sortKey="roasDelta" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Spend" sortKey="spend" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Δ Spend" sortKey="spendDelta" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Revenue" sortKey="revenue" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Δ Revenue" sortKey="revenueDelta" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Orders" sortKey="orders" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Δ Orders" sortKey="ordersDelta" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Clicks" sortKey="clicks" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Δ Clicks" sortKey="clicksDelta" sort={historySort} onSort={changeHistorySort} />
                    </th>
                    <th>
                      <SortButton label="Reklam" sortKey="adEnabled" sort={historySort} onSort={changeHistorySort} />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedHistory.map((item) => (
                    <tr key={item.id}>
                      <td>{formatDateTime(item.capturedAt)}</td>
                      <td>{formatDateTime(item.previousCapturedAt)}</td>
                      <td>{formatNumber(item.roas, 4)}</td>
                      <td>
                        <DeltaValue value={item.deltas.roas} formatter={(value) => formatNumber(value, 4)} />
                      </td>
                      <td>{formatMoney(item.spend)}</td>
                      <td>
                        <DeltaValue value={item.deltas.spend} formatter={formatMoney} />
                      </td>
                      <td>{formatMoney(item.revenue)}</td>
                      <td>
                        <DeltaValue value={item.deltas.revenue} formatter={formatMoney} />
                      </td>
                      <td>{item.orders}</td>
                      <td>
                        <DeltaValue value={item.deltas.orders} formatter={(value) => formatNumber(value, 0)} />
                      </td>
                      <td>{item.clicks}</td>
                      <td>
                        <DeltaValue value={item.deltas.clicks} formatter={(value) => formatNumber(value, 0)} />
                      </td>
                      <td>
                        <span className={item.adEnabled ? "status active" : "status inactive"}>{item.adEnabled ? "Aktif" : "Pasif"}</span>
                        {item.deltas.adEnabledChanged ? <span className="changedBadge">Değişti</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="panel emptyState">Rapor almak için filtreleri seçip “Raporu getir” butonuna basın.</section>
      )}
    </main>
  );
}
