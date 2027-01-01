// apps/tutor/src/components/portal-shell.tsx
import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { 
  ChevronDown, 
  Menu, 
  X, 
  LogOut, 
  User, 
  LayoutDashboard,
  BookOpen,
  PlusSquare,
  Users,
  ClipboardList,
  HelpCircle,
  BarChart3,
  MessageCircle,
  Award,
  Settings,
  Sparkles,
  Gauge,
  GraduationCap,
  Zap,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
} from "lucide-react";
import { useState, type ReactNode, useRef, useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { ThemeSelect } from "@/components/theme-provider";
import { useMobileNavigation } from "../../../use-mobile-navigation";
import { EmeraldAndroidBottomNav, InitialsAvatar } from "../../../emerald-ui";

export type NavItem = { 
  label: string; 
  to: string; 
  icon: ReactNode; 
  badge?: string | number;
  section?: string;
};

export type NavSection = { 
  label: string; 
  items: NavItem[];
  icon?: ReactNode;
};

export function PortalShell({
  nav,
  navSections,
  title,
  user,
  accent = "tutor",
  onLogout,
}: {
  nav?: NavItem[];
  navSections?: NavSection[];
  title: string;
  user?: { name: string; role: string; initials: string; email?: string; avatar?: string | null } | null;
  accent?: "student" | "tutor" | "admin";
  onLogout?: () => void;
}) {
  const safeUser = user ?? { name: "Loading…", role: "User", initials: "…", avatar: null };
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();

  
  const accentLabel = accent === "student" ? "Student" : accent === "tutor" ? "Tutor" : "Admin";
  const {
    isOpen: mobileNavOpen,
    setIsOpen: setMobileNavOpen,
    panelRef: mobileNavPanelRef,
    triggerRef: mobileNavTriggerRef,
  } = useMobileNavigation();
  const isStudyPage = /^\/admin\/learning\/[^/]+$/.test(pathname.replace(/\/$/, ""));
  const [desktopNavCollapsed, setDesktopNavCollapsed] = useState(isStudyPage);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDesktopNavCollapsed(isStudyPage);
  }, [isStudyPage]);

  // Close user menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(event.target as Node)) {
        setHeaderMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setHeaderMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const normalizePath = (path: string) => {
    if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
    return path;
  };
  const normalizedPath = normalizePath(pathname);

  const isActiveItem = (to: string) => {
    const currentPath = normalizedPath;
    const targetPath = normalizePath(to);
    if (currentPath === targetPath) return true;
    return currentPath.startsWith(`${targetPath}/`);
  };
  const activeNavItems = (
    navSections ? navSections.flatMap((section) => section.items) : (nav ?? [])
  )
    .filter((item) => isActiveItem(item.to))
    .sort((a, b) => normalizePath(b.to).length - normalizePath(a.to).length);
  const routeTitle = normalizedPath.match(/^\/admin\/learning\/course\/[^/]+$/)
    ? "Course details"
    : (normalizedPath.split("/").filter(Boolean).at(-1)?.replace(/[-_]/g, " ") ?? title).replace(
        /\b\w/g,
        (character) => character.toUpperCase(),
      );
  const activeTabTitle = activeNavItems[0]?.label ?? routeTitle;

  const getUserName = () => {
    return safeUser.name || "User";
  };

  const getUserDisplayName = () => {
    if (!safeUser?.name) return "User";
    const firstName = safeUser.name.split(" ")[0];
    return firstName || "User";
  };

  const getUserRole = () => {
    return safeUser.role || "User";
  };

  const handleLogout = async () => {
    if (onLogout) {
      onLogout();
    }
    setHeaderMenuOpen(false);
  };

  // Get accent color classes
  const accentColors = {
    admin: {
      primary: 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600',
      primaryText: 'text-blue-600 dark:text-blue-400',
      primaryBg: 'bg-blue-50 dark:bg-blue-900/20',
      border: 'border-blue-200 dark:border-blue-800',
      hover: 'hover:bg-blue-50 dark:hover:bg-blue-900/20',
      ring: 'ring-blue-200 dark:ring-blue-800',
    },
    tutor: {
      primary: 'bg-purple-600 hover:bg-purple-700 dark:bg-purple-500 dark:hover:bg-purple-600',
      primaryText: 'text-purple-600 dark:text-purple-400',
      primaryBg: 'bg-purple-50 dark:bg-purple-900/20',
      border: 'border-purple-200 dark:border-purple-800',
      hover: 'hover:bg-purple-50 dark:hover:bg-purple-900/20',
      ring: 'ring-purple-200 dark:ring-purple-800',
    },
    student: {
      primary: 'bg-green-600 hover:bg-green-700 dark:bg-green-500 dark:hover:bg-green-600',
      primaryText: 'text-green-600 dark:text-green-400',
      primaryBg: 'bg-green-50 dark:bg-green-900/20',
      border: 'border-green-200 dark:border-green-800',
      hover: 'hover:bg-green-50 dark:hover:bg-green-900/20',
      ring: 'ring-green-200 dark:ring-green-800',
    },
  };

  const accentStyle = accentColors[accent] || accentColors.tutor;

  // Build sections from nav or use provided navSections
  const defaultSections: NavSection[] = [
    {
      label: "Quick Access",
      icon: <Zap className="w-3.5 h-3.5" />,
      items: nav?.filter(item => item.section === "quick-access") || []
    },
    {
      label: "Courses",
      icon: <BookOpen className="w-3.5 h-3.5" />,
      items: nav?.filter(item => item.section === "courses") || []
    },
    {
      label: "Students",
      icon: <Users className="w-3.5 h-3.5" />,
      items: nav?.filter(item => item.section === "students") || []
    },
    {
      label: "Analytics",
      icon: <BarChart3 className="w-3.5 h-3.5" />,
      items: nav?.filter(item => item.section === "analytics") || []
    },
    {
      label: "Communication",
      icon: <MessageCircle className="w-3.5 h-3.5" />,
      items: nav?.filter(item => item.section === "communication") || []
    },
    {
      label: "Settings",
      icon: <Settings className="w-3.5 h-3.5" />,
      items: nav?.filter(item => item.section === "settings") || []
    }
  ].filter(section => section.items.length > 0);

  const sections = navSections || defaultSections;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Mobile Navigation Overlay */}
      {mobileNavOpen && (
        <>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 z-40 bg-black/40 lg:hidden animate-in fade-in duration-200"
            aria-label="Close navigation menu"
          />
          <aside
            ref={mobileNavPanelRef}
            id="portal-mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Main navigation"
            tabIndex={-1}
            className="portal-sidebar portal-mobile-sidebar admin-sidebar fixed inset-y-0 left-0 z-50 w-[85vw] max-w-[320px] border-r lg:hidden animate-in slide-in-from-left duration-300"
          >
            <div className="portal-sidebar-brand-row">
              <button
                onClick={() => setMobileNavOpen(false)}
                className="portal-sidebar-close"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="portal-sidebar-profile">
              <div className="portal-sidebar-avatar-wrap mb-0">
                <div className="portal-sidebar-avatar overflow-hidden">
                  <InitialsAvatar src={safeUser.avatar} name={safeUser.name} size="fill" />
                </div>
                <Link
                  to="/admin/settings"
                  onClick={() => setMobileNavOpen(false)}
                  className="portal-sidebar-avatar-edit"
                  aria-label="Edit profile"
                >
                  <Pencil className="h-3 w-3" />
                </Link>
              </div>
              {!desktopNavCollapsed && (
                <div className="emerald-reference-name mt-2">
                  {safeUser.name}
                  <div className="text-[10px] font-normal text-secondary">{safeUser.role}</div>
                </div>
              )}
            </div>
            <nav className="portal-sidebar-nav">
              {sections.map((section) => (
                <div key={section.label} className="portal-sidebar-section">
                  <div className="portal-sidebar-section-title">{section.label}</div>
                  <ul className="space-y-0.5">
                    {section.items.map((item) => {
                      const active = isActiveItem(item.to);
                      return (
                        <li key={item.to}>
                          <Link
                            to={item.to}
                            onClick={() => setMobileNavOpen(false)}
                            data-tooltip={item.label}
                            aria-current={active ? "page" : undefined}
                            className="portal-sidebar-link"
                          >
                            {item.icon}
                            <span className="portal-sidebar-link-label">{item.label}</span>
                            {item.badge != null && <span className="ml-auto text-xs">{item.badge}</span>}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>

            {/* Mobile User Section */}
            <div className="portal-sidebar-footer">
              <button
                onClick={handleLogout}
                className="portal-sidebar-logout"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Desktop Sidebar */}
      <aside className={`portal-sidebar admin-sidebar fixed inset-y-0 left-0 z-30 hidden border-r lg:flex lg:flex-col ${desktopNavCollapsed ? "is-collapsed w-[82px]" : "w-[300px]"}`}>
        <div className="portal-sidebar-brand-row">
          <button type="button" className="portal-sidebar-toggle" onClick={() => setDesktopNavCollapsed((collapsed) => !collapsed)} aria-label={desktopNavCollapsed ? "Expand navigation" : "Collapse navigation"} title={desktopNavCollapsed ? "Expand navigation" : "Collapse navigation"}>
            {desktopNavCollapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
          </button>
        </div>
        <div className="portal-sidebar-profile">
          <div className="portal-sidebar-avatar-wrap mb-0">
            <div className="portal-sidebar-avatar overflow-hidden">
              <InitialsAvatar src={safeUser.avatar} name={safeUser.name} size="fill" />
            </div>
            <Link
              to="/admin/settings"
              className="portal-sidebar-avatar-edit"
              aria-label="Edit profile"
              title="Edit profile"
            >
              <Pencil className="h-3 w-3" />
            </Link>
          </div>
          {!desktopNavCollapsed && (
            <div className="emerald-reference-name mt-2">
              {safeUser.name}
              <div className="text-[10px] font-normal text-secondary">{safeUser.role}</div>
            </div>
          )}
        </div>
        <nav className="portal-sidebar-nav">
          {sections.map((section) => (
            <div key={section.label} className="portal-sidebar-section">
              <div className="portal-sidebar-section-title">{section.label}</div>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const active = isActiveItem(item.to);
                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        aria-current={active ? "page" : undefined}
                        data-tooltip={item.label}
                        aria-label={desktopNavCollapsed ? item.label : undefined}
                        title={desktopNavCollapsed ? item.label : undefined}
                        className="portal-sidebar-link"
                      >
                        {item.icon}
                        <span className="portal-sidebar-link-label">{item.label}</span>
                        {!desktopNavCollapsed && item.badge != null && <span className="ml-auto text-xs">{item.badge}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className={`portal-sidebar-footer ${desktopNavCollapsed ? "p-2" : "p-3"}`}>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className={`portal-sidebar-logout ${desktopNavCollapsed ? "is-collapsed" : ""}`}
            aria-label="Logout"
            title={desktopNavCollapsed ? "Logout" : undefined}
          >
            <LogOut className="h-5 w-5" />
            {!desktopNavCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className={desktopNavCollapsed ? "lg:pl-[82px]" : "lg:pl-[300px]"}>
        <header className="student-top-app-bar sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between border-b px-3 sm:px-6 backdrop-blur-md">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              ref={mobileNavTriggerRef}
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="student-mobile-menu-button grid h-11 w-11 shrink-0 place-items-center rounded-xl border lg:hidden"
              aria-label="Open navigation"
              aria-expanded={mobileNavOpen}
              aria-controls="portal-mobile-navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="truncate text-base sm:text-lg font-semibold text-white">
              {activeTabTitle}
            </h1>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="student-theme-control">
              <ThemeSelect />
            </div>
            <span className="hidden xs:inline-block text-xs sm:text-sm text-white/75">
              {getUserDisplayName()}
            </span>
            <div className="relative" ref={headerMenuRef}>
              <button
                type="button"
                onClick={() => setHeaderMenuOpen((open) => !open)}
                aria-label="Open profile menu"
                aria-haspopup="true"
                aria-expanded={headerMenuOpen}
                className="student-header-avatar grid h-9 w-9 place-items-center overflow-hidden rounded-full text-xs font-semibold transition hover:scale-105"
              >
                <InitialsAvatar src={safeUser.avatar} name={safeUser.name} size="fill" />
              </button>
              {headerMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl animate-in fade-in slide-in-from-top-2 duration-150 dark:border-gray-700 dark:bg-gray-800">
                  <div className="border-b border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-900/50">
                    <div className="flex items-center gap-3">
                      <div className={`grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full ${accentStyle.primary} text-sm font-semibold text-white`}>
                        <InitialsAvatar src={safeUser.avatar} name={safeUser.name} size="fill" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{getUserName()}</p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">{user?.email || getUserRole()}</p>
                      </div>
                    </div>
                  </div>
                  <div className="p-1.5">
                    <Link to="/admin/settings" onClick={() => setHeaderMenuOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-gray-700 transition hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700">
                      <User className="h-4 w-4 text-gray-500 dark:text-gray-400" /> Profile & settings
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="portal-logout-menu-item flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>
        <div className="relative">
          <main
            className={`mx-auto min-h-[calc(100vh-4rem)] max-w-[1600px] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8 2xl:max-w-[1800px] 2xl:px-12 ${
              isStudyPage
                ? "student-mobile-main student-study-main-shell"
                : "emerald-page-container"
            }`}
          >
            <Outlet />
          </main>
        </div>
        <EmeraldAndroidBottomNav
          items={[
            { label: "Dashboard", href: "/admin/dashboard", icon: nav.find((item) => item.to === "/admin/dashboard")?.icon ?? <LayoutDashboard /> },
            { label: "Courses", href: "/admin/courses", icon: nav.find((item) => item.to === "/admin/courses")?.icon ?? <BookOpen /> },
            { label: "Students", href: "/admin/students", icon: nav.find((item) => item.to === "/admin/students")?.icon ?? <Users /> },
            { label: "Settings", href: "/admin/settings", icon: nav.find((item) => item.to === "/admin/settings")?.icon ?? <Settings /> },
          ]}
          activeHref={pathname}
          onNavigate={(href) => void navigate({ to: href })}
        />
        <Toaster />
      </div>
    </div>
  );
}
