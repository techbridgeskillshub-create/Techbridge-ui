import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Clock3, LogOut, Monitor, Moon, Play, Sun, Users } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const initialsAvatarThemes = ["violet", "emerald", "cyan", "amber", "rose"] as const;

function getInitialsAvatarContent(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join("").toUpperCase();
  return `${Array.from(parts[0])[0]}${Array.from(parts[parts.length - 1])[0]}`.toUpperCase();
}

function getInitialsAvatarTheme(name: string) {
  let hash = 0;
  for (const character of name.trim().toLowerCase()) {
    hash = (character.charCodeAt(0) + ((hash << 5) - hash)) | 0;
  }
  return initialsAvatarThemes[(hash >>> 0) % initialsAvatarThemes.length];
}

export function InitialsAvatar({
  name,
  src,
  size = 72,
  online = false,
  className = "",
}: {
  name: string;
  src?: string | null;
  size?: number | "fill";
  online?: boolean;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const safeName = name.trim() || "User";
  const showImage = Boolean(src && failedSrc !== src);
  const dimension = size === "fill" ? "100%" : `${size}px`;

  return (
    <span
      className={`initials-avatar initials-avatar-theme-${getInitialsAvatarTheme(safeName)}${showImage ? " has-photo" : ""}${className ? ` ${className}` : ""}`}
      style={{ width: dimension, height: dimension }}
      role="img"
      aria-label={`${safeName}${online ? ", online" : ""}`}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt=""
          aria-hidden="true"
          onError={() => setFailedSrc(src ?? null)}
        />
      ) : (
        <span className="initials-avatar-text">{getInitialsAvatarContent(safeName)}</span>
      )}
      {online && <span className="initials-avatar-status" aria-hidden="true" />}
    </span>
  );
}

export type ThemeMode = "light" | "dark" | "system";
export const EMERALD_THEME_KEY = "emerald-ui-theme";
export const LEGACY_THEME_KEY = "bridge-skills-theme";

export function resolveTheme(theme: ThemeMode): "light" | "dark" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return theme;
}

export function applyEmeraldTheme(theme: ThemeMode) {
  const resolved = resolveTheme(theme);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.style.colorScheme = resolved;
  window.localStorage.setItem(EMERALD_THEME_KEY, resolved);
  if (theme === "system") window.localStorage.setItem(EMERALD_THEME_KEY, "system");
  window.dispatchEvent(new CustomEvent("emerald-theme-change", { detail: resolved }));
}

export function getInitialTheme(): ThemeMode {
  const emeraldTheme = window.localStorage.getItem(EMERALD_THEME_KEY);
  if (emeraldTheme === "light" || emeraldTheme === "dark" || emeraldTheme === "system") return emeraldTheme;
  const legacyTheme = window.localStorage.getItem(LEGACY_THEME_KEY);
  if (legacyTheme === "light" || legacyTheme === "dark" || legacyTheme === "system") return legacyTheme;
  return "system";
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const resolved = typeof window === "undefined" ? "light" : resolveTheme(theme);

  useEffect(() => {
    applyEmeraldTheme(theme);
  }, [theme]);

  const toggle = () => setTheme(resolved === "dark" ? "light" : "dark");
  return (
    <button
      type="button"
      className={`btn btn-secondary btn-sm emerald-focus ${className}`}
      aria-label={resolved === "dark" ? "Switch to Light" : "Switch to Dark"}
      onClick={toggle}
    >
      {resolved === "dark" ? "Switch to Light" : "Switch to Dark"}
    </button>
  );
}

export function EmeraldThemeSelect({
  theme,
  onChange,
  className = "",
}: {
  theme: ThemeMode;
  onChange: (theme: ThemeMode) => void;
  className?: string;
}) {
  const resolved = resolveTheme(theme);
  const options: { value: ThemeMode; label: string; icon: typeof Monitor }[] = [
    { value: "system", label: "Auto", icon: Monitor },
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
  ];

  return (
    <div className={`ui-segmented ${className}`} role="group" aria-label="Color theme">
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          aria-pressed={theme === option.value}
          title={`${option.label} theme`}
          className={theme === option.value ? "active" : ""}
          onClick={() => onChange(option.value)}
        >
          <option.icon className="emerald-theme-mobile-icon" aria-hidden="true" />
          <span className="emerald-theme-desktop-label">{option.label}</span>
        </button>
      ))}
      <span className="sr-only">Resolved theme: {resolved}</span>
    </div>
  );
}

export function EmeraldErrorReporter({
  application,
  submitError,
  initialError,
}: {
  application: "student" | "tutor" | "admin";
  submitError: (error: Error) => Promise<void>;
  initialError?: Error;
}) {
  const [pendingError, setPendingError] = useState<Error | null>(initialError ?? null);
  const [isOpen, setIsOpen] = useState(Boolean(initialError));
  const [manualMessage, setManualMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    if (initialError) {
      setPendingError(initialError);
      setIsOpen(true);
    }
  }, [initialError]);

  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      const error =
        event.error instanceof Error
          ? event.error
          : new Error(event.message || "An unexpected application error occurred.");
      setPendingError((current) => current ?? error);
      setIsOpen(true);
    };
    const handleRejection = (event: PromiseRejectionEvent) => {
      const error =
        event.reason instanceof Error
          ? event.reason
          : new Error(String(event.reason ?? "An unhandled promise rejection occurred."));
      setPendingError((current) => current ?? error);
      setIsOpen(true);
    };
    const handleApiError = (event: Event) => {
      const error =
        event instanceof CustomEvent && event.detail instanceof Error
          ? event.detail
          : new Error("An API request failed.");
      setPendingError((current) => current ?? error);
      setIsOpen(true);
    };
    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleRejection);
    window.addEventListener("techbridge-api-error", handleApiError);
    return () => {
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleRejection);
      window.removeEventListener("techbridge-api-error", handleApiError);
    };
  }, []);

  const close = () => {
    setPendingError(null);
    setManualMessage("");
    setIsOpen(false);
    setSent(false);
    setFailure(null);
  };
  const send = async () => {
    const reportError = pendingError ?? new Error(manualMessage.trim());
    if (!reportError.message.trim()) {
      setFailure("Describe the problem before sending the report.");
      return;
    }
    setSending(true);
    setFailure(null);
    try {
      await submitError(reportError);
      setSent(true);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "The error report could not be sent.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {isOpen && typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[9999] grid place-items-center bg-black/55 p-4" role="presentation">
            <section
              className="w-full max-w-md rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-labelledby="emerald-error-title"
              aria-describedby="emerald-error-description"
            >
              <h2 id="emerald-error-title" className="text-lg font-semibold">
                {sent ? "Report sent" : pendingError ? "Something went wrong" : "Report a problem"}
              </h2>
              <p id="emerald-error-description" className="mt-2 text-sm text-muted-foreground">
                {sent
                  ? "Thank you. The development team can review this report."
                  : `Your ${application} app report includes the page path${pendingError ? " and technical error details" : ""}. Do not include passwords or other sensitive information.`}
              </p>
              {!sent && pendingError && (
                <details className="mt-3 rounded-lg bg-muted p-3 text-xs">
                  <summary className="cursor-pointer font-medium">Error details</summary>
                  <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-words">
                    {pendingError.message}
                  </pre>
                </details>
              )}
              {!sent && !pendingError && (
                <label className="mt-4 block text-sm font-medium">
                  What happened?
                  <textarea
                    className="mt-2 min-h-28 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-normal text-foreground"
                    value={manualMessage}
                    onChange={(event) => setManualMessage(event.target.value)}
                    placeholder="Describe what you were doing and what went wrong."
                    maxLength={2000}
                    autoFocus
                  />
                </label>
              )}
              {failure && (
                <p className="mt-3 text-sm text-destructive" role="alert">
                  {failure}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                {!sent && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={close}
                    disabled={sending}
                  >
                    Cancel
                  </button>
                )}
                {sent ? (
                  <>
                    <a href={`/${application}/dashboard`} className="btn btn-secondary btn-sm">
                      Back to Home
                    </a>
                    <button type="button" className="btn btn-primary btn-sm" onClick={close}>
                      Close
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void send()}
                    disabled={sending || (!pendingError && !manualMessage.trim())}
                  >
                    {sending ? "Sending…" : "Send report"}
                  </button>
                )}
              </div>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}

export type EmeraldNavItem = {
  label: string;
  href: string;
  icon: ReactNode;
  badge?: string | number;
  tooltip?: string;
};

export type EmeraldNavSection = {
  label?: string;
  items: EmeraldNavItem[];
};

export function EmeraldSideNav({
  collapsed,
  onToggle,
  brand = "EMERALD",
  sections,
  activeHref,
  onNavigate,
  user,
  onProfile,
  onLogout,
}: {
  collapsed: boolean;
  onToggle: () => void;
  brand?: string;
  sections: EmeraldNavSection[];
  activeHref: string;
  onNavigate: (href: string) => void;
  user?: { name: string; role: string; initials: string; avatar?: string | null };
  onProfile?: () => void;
  onLogout?: () => void;
}) {
  const safeUser = user ?? { name: "Loading", role: "Learner", initials: "..." };
  const isActive = (href: string) => activeHref === href || activeHref.startsWith(`${href}/`);

  return (
    <aside className={`emerald-side-nav ${collapsed ? "collapsed" : ""}`} aria-label="Primary navigation">
      <div>
        <div className="emerald-side-top">
          {!collapsed && <span className="emerald-side-brand">{brand}</span>}
          <button
            type="button"
            className="emerald-icon-btn emerald-focus"
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            aria-expanded={!collapsed}
            onClick={onToggle}
          >
            {collapsed ? <ChevronRight /> : <ChevronLeft />}
          </button>
        </div>

        {user && (
          <button type="button" className="emerald-user-profile emerald-focus" onClick={onProfile} aria-label="Open profile">
            <span className="emerald-avatar-wrap">
              <InitialsAvatar
                className="emerald-avatar-lg"
                src={safeUser.avatar}
                name={safeUser.name}
                size={collapsed ? 38 : 56}
              />
              <span className="emerald-avatar-edit hide-collapsed" aria-hidden="true">✎</span>
            </span>
            <span className="hide-collapsed">
              <strong className="emerald-user-name">{safeUser.name}</strong>
              <small className="emerald-user-role">{safeUser.role}</small>
            </span>
          </button>
        )}

        <nav className="emerald-nav-groups">
          {sections.map((section, sectionIndex) => (
            <div className="emerald-nav-group" key={section.label ?? sectionIndex}>
              {section.label && !collapsed && <span className="emerald-nav-section-label">{section.label}</span>}
              {section.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <button
                    type="button"
                    key={item.href}
                    data-tooltip={item.tooltip ?? item.label}
                    className={`emerald-nav-link emerald-focus ${active ? "active" : ""}`}
                    aria-current={active ? "page" : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    onClick={() => onNavigate(item.href)}
                  >
                    <span className="emerald-nav-icon">{item.icon}</span>
                    {!collapsed && <span>{item.label}</span>}
                    {!collapsed && item.badge != null && <span className="emerald-nav-badge">{item.badge}</span>}
                    {collapsed && item.badge != null && <span className="emerald-nav-badge" aria-label={`${item.badge} notifications`} />}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <button
        type="button"
        className="emerald-logout-btn emerald-focus"
        aria-label="Logout"
        data-tooltip="Logout"
        onClick={onLogout}
      >
        <LogOut />
        {!collapsed && <span>Logout</span>}
      </button>
    </aside>
  );
}

export function EmeraldTopNav({
  breadcrumbs,
  search,
  onSearch,
  searchPlaceholder = "Search",
  actions,
  themeControl,
}: {
  breadcrumbs: ReactNode;
  search?: string;
  onSearch?: (value: string) => void;
  searchPlaceholder?: string;
  actions?: ReactNode;
  themeControl?: ReactNode;
}) {
  return (
    <header className="emerald-top-nav">
      <div className="emerald-breadcrumbs">{breadcrumbs}</div>
      <div className="emerald-top-right">
        {onSearch && (
          <label className="emerald-search-pill">
            <span className="sr-only">Search</span>
            <input
              type="search"
              value={search ?? ""}
              onChange={(event) => onSearch(event.target.value)}
              placeholder={searchPlaceholder}
            />
          </label>
        )}
        {actions}
        {themeControl}
      </div>
    </header>
  );
}

export function EmeraldAndroidBottomNav({
  items,
  activeHref,
  onNavigate,
}: {
  items: EmeraldNavItem[];
  activeHref: string;
  onNavigate: (href: string) => void;
}) {
  return (
    <nav className="emerald-android-bottom-nav" aria-label="Mobile navigation">
      {items.slice(0, 4).map((item) => {
        const active = activeHref === item.href || activeHref.startsWith(`${item.href}/`);
        return (
          <button
            type="button"
            key={item.href}
            className={`emerald-android-nav-item ${active ? "active" : ""}`}
            aria-current={active ? "page" : undefined}
            onClick={() => onNavigate(item.href)}
          >
            <span className="emerald-android-nav-indicator">
              {item.icon}
              {item.badge != null && <span className="emerald-nav-danger-dot" aria-label="Unread item" />}
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function EmeraldButton({
  variant = "primary",
  size,
  pill,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "lg";
  pill?: boolean;
}) {
  return (
    <button
      type="button"
      className={`btn btn-${variant}${size ? ` btn-${size}` : ""}${pill ? " btn-pill" : ""} ${className}`}
      {...props}
    />
  );
}

export function EmeraldInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`ui-input emerald-focus ${props.className ?? ""}`} />;
}

export function EmeraldTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`ui-textarea emerald-focus ${props.className ?? ""}`} />;
}

export function EmeraldBadge({
  variant = "accent",
  pill,
  children,
  className = "",
}: {
  variant?: "accent" | "neutral" | "warning" | "info" | "purple";
  pill?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return <span className={`badge badge-${variant}${pill ? " badge-pill" : ""} ${className}`}>{children}</span>;
}

export function EmeraldCard({
  children,
  interactive,
  className = "",
}: {
  children: ReactNode;
  interactive?: boolean;
  className?: string;
}) {
  return <div className={`ui-card ${interactive ? "ui-card-interactive" : ""} ${className}`}>{children}</div>;
}

export function EmeraldSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}) {
  return (
    <label className="ui-check">
      <span className="switch">
        <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-label={label} />
        <span className="switch-slider" />
      </span>
      {label && <span>{label}</span>}
    </label>
  );
}

export function EmeraldCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
}) {
  return (
    <label className="ui-check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="ui-check-box" />
      {label}
    </label>
  );
}

export function EmeraldTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: string; label: ReactNode }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="ui-tabs" role="tablist">
      {tabs.map((tab) => (
        <button
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          key={tab.value}
          className={`ui-tab ${value === tab.value ? "active" : ""}`}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function SegmentedControl({
  options,
  value,
  onChange,
}: {
  options: { value: string; label: ReactNode }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="ui-segmented" role="group">
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          className={value === option.value ? "active" : ""}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const safeValue = Math.max(0, Math.min(100, value));
  return (
    <div>
      {label && <div className="mb-1 text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{label}</div>}
      <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={safeValue}>
        <div className="progress-fill" style={{ width: `${safeValue}%` }} />
      </div>
    </div>
  );
}

export function SkillMasteryRing({ value, size = 64, label }: { value: number; size?: number; label?: string }) {
  const safeValue = Math.max(0, Math.min(100, value));
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="flex flex-col items-center gap-1 text-center" role="img" aria-label={label ?? `${safeValue}% mastery`}>
      <svg className="ring-svg" width={size} height={size} viewBox="0 0 64 64">
        <circle className="ring-bg" cx="32" cy="32" r={radius} />
        <circle
          className="ring-fg"
          cx="32"
          cy="32"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - safeValue / 100)}
        />
      </svg>
      <strong className="text-xs">{safeValue}%</strong>
      {label && <span className="text-[10px]" style={{ color: "var(--text-secondary)" }}>{label}</span>}
    </div>
  );
}

export function StreakHeatmap({ values, onSelect }: { values: number[]; onSelect?: (index: number, level: number) => void }) {
  return (
    <div className="heatmap-grid" role="grid" aria-label="90-day activity">
      {values.slice(0, 90).map((level, index) => (
        <button
          type="button"
          role="gridcell"
          key={index}
          className={`heat-cell l${Math.max(0, Math.min(4, level))}`}
          title={`Day ${index + 1}: level ${level}`}
          onClick={() => onSelect?.(index, level)}
        />
      ))}
    </div>
  );
}

export function WeeklyBarsChart({ values, labels, onSelect }: { values: number[]; labels: string[]; onSelect?: (index: number) => void }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-36 items-end justify-around gap-2 px-2 pb-5">
      {values.map((value, index) => (
        <button type="button" key={labels[index] ?? index} className="flex h-full flex-1 flex-col items-center justify-end gap-1" onClick={() => onSelect?.(index)} aria-label={`${labels[index] ?? `Bar ${index + 1}`}: ${value}`}>
          <span className="w-full max-w-10 rounded-t" style={{ height: `${(value / max) * 100}%`, background: "linear-gradient(180deg,var(--accent-bright),var(--accent-deep))" }} />
          <span className="text-[10px]" style={{ color: "var(--text-secondary)" }}>{labels[index]}</span>
        </button>
      ))}
    </div>
  );
}

export function AreaChart({ values, labels }: { values: number[]; labels?: string[] }) {
  const width = 300;
  const height = 140;
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => ({
    x: values.length === 1 ? 0 : (index / (values.length - 1)) * width,
    y: height - (value / max) * (height - 18),
  }));
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const area = `${line} L ${width} ${height} L 0 ${height} Z`;
  return (
    <svg className="h-auto w-full" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Area chart">
      <defs>
        <linearGradient id="emeraldAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity=".35" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#emeraldAreaGrad)" />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      {points.map((point, index) => (
        <circle key={index} cx={point.x} cy={point.y} r="4" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2">
          <title>{labels?.[index] ? `${labels[index]}: ` : ""}{values[index]}</title>
        </circle>
      ))}
    </svg>
  );
}

export function EmeraldAlert({ variant = "default", children }: { variant?: "default" | "warning" | "danger"; children: ReactNode }) {
  return (
    <div className={`emerald-alert ${variant !== "default" ? variant : ""}`} role={variant === "danger" ? "alert" : "status"}>
      <span className="status-dot" />
      <div>{children}</div>
    </div>
  );
}

export function EmeraldModal({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean;
  title: ReactNode;
  children: ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="modal-box" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
        <header className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: "var(--border-subtle)" }}>
          <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>{title}</h2>
          <EmeraldButton variant="ghost" size="sm" aria-label="Close" onClick={onClose}>Close</EmeraldButton>
        </header>
        <div className="p-5">{children}</div>
      </section>
    </div>
  );
}

export function EmeraldToast({
  open,
  children,
  onDismiss,
}: {
  open: boolean;
  children: ReactNode;
  onDismiss?: () => void;
}) {
  useEffect(() => {
    if (!open || !onDismiss) return;
    const timer = window.setTimeout(onDismiss, 2300);
    return () => window.clearTimeout(timer);
  }, [open, onDismiss]);
  if (!open) return null;
  return (
    <div className="emerald-toast" role="status">
      <span className="status-dot" />
      <div className="flex-1">{children}</div>
      {onDismiss && <EmeraldButton variant="ghost" size="sm" aria-label="Dismiss" onClick={onDismiss}>×</EmeraldButton>}
    </div>
  );
}

export function EmeraldTable({
  headers,
  rows,
}: {
  headers: ReactNode[];
  rows: ReactNode[][];
}) {
  return (
    <table className="ui-table">
      <thead><tr>{headers.map((header, index) => <th key={index}>{header}</th>)}</tr></thead>
      <tbody>{rows.map((row, rowIndex) => (
        <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
      ))}</tbody>
    </table>
  );
}

export function EmeraldSkeleton({ className = "", circle = false, pill = false }: { className?: string; circle?: boolean; pill?: boolean }) {
  return <div aria-busy="true" className={`sk ${circle ? "sk-circle" : ""}${pill ? " sk-pill" : ""} ${className}`} />;
}

export function EmeraldDropdown({
  label,
  items,
}: {
  label: ReactNode;
  items: { label: ReactNode; selected?: boolean; dividerBefore?: boolean; onClick?: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const outside = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <div className={`dropdown ${open ? "open" : ""}`} ref={ref}>
      <button type="button" className="dropdown-trigger" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span>{label}</span><span aria-hidden="true">⌄</span>
      </button>
      <div className="dropdown-menu">
        {items.map((item, index) => (
          <div key={index}>
            {item.dividerBefore && <div className="dropdown-divider" />}
            <button type="button" className={`dropdown-item ${item.selected ? "selected" : ""}`} onClick={() => { item.onClick?.(); setOpen(false); }}>
              {item.label}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export type EmeraldCourseCardProps = {
  title: string;
  author: string;
  category: string;
  track: string;
  thumbnail?: string | null;
  bannerVariant: "word" | "prompt" | "excel";
  level: string;
  lessonsCount: number;
  durationDays: number;
  durationLabel?: string;
  description?: string;
  learnersCount: number;
  price: string;
  isFree: boolean;
  detailText?: string;
  bookmarked?: boolean;
  bookmarkDisabled?: boolean;
  onBookmark?: () => void;
  onView?: () => void;
  footerAction?: ReactNode;
  continueLabel?: string;
  status?: string;
  progress?: number;
};

export function EmeraldCourseCard({
  title,
  author,
  category,
  track,
  thumbnail,
  bannerVariant,
  level,
  lessonsCount,
  durationDays,
  durationLabel,
  description,
  learnersCount,
  price,
  isFree,
  detailText,
  bookmarked = false,
  bookmarkDisabled = false,
  onBookmark,
  onView,
  footerAction,
  continueLabel = "View course",
  status,
  progress,
}: EmeraldCourseCardProps) {
  const tile = bannerVariant === "word" ? "W" : bannerVariant === "prompt" ? "✦" : "X";
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);
  const showThumbnail = Boolean(thumbnail && failedThumbnail !== thumbnail);
  const categoryValue = category.trim().replace(/^subcategory\s*:\s*/i, "").trim();
  const subcategory = /^(subcategory|course|uncategorized|not specified)$/i.test(categoryValue)
    ? ""
    : categoryValue;
  const trackValue = (track.trim() || level.trim()).replace(/^level\s*:\s*/i, "").trim();
  const levelLabel = /^(level|not specified|unknown)$/i.test(trackValue) ? "" : trackValue;
  const isCardActionable = Boolean(onView || footerAction);

  const activateCard = (card: HTMLElement) => {
    if (onView) {
      onView();
      return;
    }
    card.querySelector<HTMLAnchorElement>("a[href]")?.click();
  };

  return (
    <article
      className="emerald-course-card"
      role={isCardActionable ? "link" : undefined}
      tabIndex={isCardActionable ? 0 : undefined}
      aria-label={isCardActionable ? `Open ${title}` : undefined}
      onClick={(event) => {
        if (!isCardActionable || (event.target instanceof Element && event.target.closest("a, button"))) {
          return;
        }
        activateCard(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (
          !isCardActionable ||
          event.target !== event.currentTarget ||
          (event.key !== "Enter" && event.key !== " ")
        ) {
          return;
        }
        event.preventDefault();
        activateCard(event.currentTarget);
      }}
    >
      <div className={`emerald-course-banner ${bannerVariant}${showThumbnail ? " has-thumbnail" : ""}`}>
        {showThumbnail && (
          <img
            className="emerald-course-thumbnail"
            src={thumbnail ?? undefined}
            alt={`${title} course thumbnail`}
            loading="lazy"
            decoding="async"
            onError={() => setFailedThumbnail(thumbnail ?? "")}
          />
        )}
        {!showThumbnail && (
          <>
            <span className="emerald-course-dash" />
            <span className="emerald-course-dash-right" aria-hidden="true" />
            <span className={`emerald-course-tile ${bannerVariant}`}>{tile}</span>
          </>
        )}
        {subcategory && <span className="emerald-course-category">{subcategory}</span>}
        {onBookmark && (
          <button
            type="button"
            className="emerald-course-bookmark"
            aria-label={bookmarked ? "Remove course bookmark" : "Bookmark course"}
            aria-pressed={bookmarked}
            disabled={bookmarkDisabled}
            onClick={onBookmark}
          >
            {bookmarked ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
      <div className="emerald-course-body">
        <div className="emerald-course-title-row">
          <h3 className="emerald-course-title">{title}</h3>
          {levelLabel && <span className="emerald-course-track">{levelLabel}</span>}
        </div>
        <p className="emerald-course-author">By {author}</p>
        {description?.trim() && (
          <p className="emerald-course-summary">{description.trim()}</p>
        )}
        {detailText && <p className="emerald-course-author">{detailText}</p>}
        {status && !status.toLowerCase().startsWith("enrolled") && (
          <span className="badge badge-accent badge-pill mt-1 self-start">
            {status}{typeof progress === "number" ? ` · ${Math.round(Math.max(0, Math.min(100, progress)))}%` : ""}
          </span>
        )}
        {typeof progress === "number" && (
          <div
            className="emerald-course-progress"
            role="progressbar"
            aria-label={`${title} progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.max(0, Math.min(100, progress)))}
          >
            <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
          </div>
        )}
        <div className="emerald-course-meta">
          <span><Users />{learnersCount.toLocaleString()} learners</span>
          <span><Play />{lessonsCount} lessons</span>
          <span><Clock3 />{durationLabel || `${durationDays} days`}</span>
        </div>
        <div className="emerald-course-footer">
          <strong className="emerald-course-price">{isFree ? "Free" : price}</strong>
          {footerAction ?? (
            <button type="button" className="emerald-course-view" onClick={onView}>
              {continueLabel}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function EmeraldCourseCardSkeleton() {
  return (
    <article className="emerald-course-card" aria-busy="true" aria-label="Loading course">
      <div className="emerald-course-banner" style={{ background: "var(--bg-surface-3)" }}>
        <EmeraldSkeleton className="h-[74px] w-[74px] rounded-[12px]" />
      </div>
      <div className="emerald-course-body">
        <div className="flex items-start justify-between gap-3">
          <EmeraldSkeleton className="h-4 w-2/3" />
          <EmeraldSkeleton className="h-5 w-14 sk-pill" pill />
        </div>
        <EmeraldSkeleton className="h-3 w-1/3" />
        <div className="flex gap-3">
          <EmeraldSkeleton className="h-3 w-20" />
          <EmeraldSkeleton className="h-3 w-20" />
          <EmeraldSkeleton className="h-3 w-16" />
        </div>
        <div className="mt-2 flex justify-between">
          <EmeraldSkeleton className="h-5 w-16" />
          <EmeraldSkeleton className="h-8 w-24" />
        </div>
      </div>
    </article>
  );
}
