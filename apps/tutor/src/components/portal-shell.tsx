// apps/tutor/src/components/portal-shell.tsx
import { Link, Outlet, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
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
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
} from "lucide-react";
import { useState, type ReactNode, useRef, useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { ThemeSelect } from "@/components/theme-provider";
import { useAuth } from "@/lib/auth";
import { countryFlagUrl } from "../../../countries";
import { EmeraldAndroidBottomNav } from "../../../emerald-ui";
import { useMobileNavigation } from "../../../use-mobile-navigation";
// import { AdSenseSlot } from "../../../adsense"; Temporarily disabled.

export type NavItem = {
  label: string;
  to: string;
  icon: ReactNode;
  badge?: string | number;
  section?: string;
  dividerAfter?: boolean;
};

export type NavSection = {
  label: string;
  icon?: ReactNode;
  dividerBefore?: boolean;
  dividerAfter?: boolean;
  items: NavItem[];
};

function AvatarContent({ src, initials }: { src?: string | null; initials: string }) {
  return src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials;
}

export function PortalShell({
  nav,
  navSections: providedNavSections,
  title,
  accent = "student",
}: {
  nav: NavItem[];
  navSections?: NavSection[];
  title: string;
  accent?: "student" | "tutor" | "admin";
}) {
  const auth = useAuth();
  const router = useRouter();
  const { user, logout, isLoading } = auth || {
    user: null,
    logout: async () => {},
    isLoading: false,
  };
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const accentLabel = accent === "student" ? "Student" : accent === "tutor" ? "Tutor" : "Admin";
  const {
    isOpen: mobileNavOpen,
    setIsOpen: setMobileNavOpen,
    panelRef: mobileNavPanelRef,
    triggerRef: mobileNavTriggerRef,
  } = useMobileNavigation();
  const isStudyPage = /^\/tutor\/learning\/[^/]+$/.test(pathname.replace(/\/$/, ""));
  const isTutorForum = pathname === "/tutor/forum" || pathname.startsWith("/tutor/forum/");
  const isTutorSettings = /^\/tutor\/settings(?:\/|$)/.test(pathname.replace(/\/$/, ""));
  const [desktopNavCollapsed, setDesktopNavCollapsed] = useState(isStudyPage);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDesktopNavCollapsed(isStudyPage);
  }, [isStudyPage]);

  useEffect(() => {
    if (!isLoading && !user) {
      void router.navigate({ to: "/tutor" });
    }
  }, [isLoading, router, user]);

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

    const hasChildItems = nav.some((item) => {
      const navPath = normalizePath(item.to);
      return navPath !== targetPath && navPath.startsWith(`${targetPath}/`);
    });

    if (hasChildItems) return false;
    return currentPath.startsWith(`${targetPath}/`);
  };
  const activeNavItems = (providedNavSections ?? [])
    .flatMap((section) => section.items)
    .filter((item) => isActiveItem(item.to))
    .sort((a, b) => normalizePath(b.to).length - normalizePath(a.to).length);
  const routeTitle = normalizedPath.match(/^\/tutor\/learning\/[^/]+$/)
    ? "Course learning"
    : (normalizedPath.split("/").filter(Boolean).at(-1)?.replace(/[-_]/g, " ") ?? title).replace(
        /\b\w/g,
        (character) => character.toUpperCase(),
      );
  const activeTabTitle = activeNavItems[0]?.label ?? routeTitle;

  // Get user information with fallbacks
  const getUserInitials = () => {
    if (!user) return "U";
    if (user.full_name) {
      const names = user.full_name.split(" ");
      if (names.length >= 2) {
        return (names[0][0] + names[1][0]).toUpperCase();
      }
      return names[0][0].toUpperCase();
    }
    if (user.first_name && (user.second_name ?? user.last_name)) {
      return (user.first_name[0] + (user.second_name ?? user.last_name ?? "")[0]).toUpperCase();
    }
    if (user.first_name) return user.first_name[0].toUpperCase();
    if (user.username) return user.username[0].toUpperCase();
    return "U";
  };

  const getUserName = () => {
    if (!user) return "User";
    // Try to get the most complete name
    if (user.full_name) return user.full_name;
    if (user.first_name && (user.second_name ?? user.last_name)) {
      return `${user.first_name} ${user.second_name ?? user.last_name}`;
    }
    if (user.first_name) return user.first_name;
    if (user.username) return user.username;
    return "User";
  };

  const getUserDisplayName = () => {
    if (!user) return "User";
    // For display in header, use first name or username
    if (user.first_name) return user.first_name;
    if (user.username) return user.username;
    if (user.full_name) return user.full_name.split(" ")[0];
    return "User";
  };

  const getUserRole = () => {
    if (!user) return "Unknown";
    if (user.role === "admin" || user.role === "Administrator") return "Administrator";
    if (user.role === "instructor" || user.role === "Instructor") return "Instructor · Verified";
    if (user.role === "student" || user.role === "Student") return "Student";
    return user.role || "User";
  };

  const getUserEmail = () => {
    return user?.email || "";
  };

  const getUserCountry = () => {
    return user?.country ? countryFlagUrl(String(user.country)) : "";
  };

  const handleLogout = async () => {
    await logout();
    setHeaderMenuOpen(false);
  };

  // Define navigation sections
  const legacyNavSections: Array<NavSection & { id: string }> = [
    {
      id: "quick-access",
      label: "Quick Access",
      icon: <Zap className="w-3.5 h-3.5" />,
      dividerAfter: true,
      items: nav.filter((item) => item.section === "quick-access"),
    },
    {
      id: "courses",
      label: "Courses",
      icon: <BookOpen className="w-3.5 h-3.5" />,
      items: nav.filter((item) => item.section === "courses"),
    },
    {
      id: "students",
      label: "Students",
      icon: <Users className="w-3.5 h-3.5" />,
      items: nav.filter((item) => item.section === "students"),
    },
    {
      id: "analytics",
      label: "Analytics",
      icon: <BarChart3 className="w-3.5 h-3.5" />,
      items: nav.filter((item) => item.section === "analytics"),
    },
    {
      id: "communication",
      label: "Communication",
      icon: <MessageCircle className="w-3.5 h-3.5" />,
      items: nav.filter((item) => item.section === "communication"),
    },
    {
      id: "settings",
      label: "Settings",
      icon: <Settings className="w-3.5 h-3.5" />,
      items: nav.filter((item) => item.section === "settings"),
    },
  ].filter((section) => section.items.length > 0);

  const navSections: Array<NavSection & { id: string }> = providedNavSections?.length
    ? providedNavSections.map((section) => ({
        id: section.label || section.items[0]?.to || "",
        label: section.label,
        dividerBefore: section.dividerBefore,
        dividerAfter: section.dividerAfter,
        items: section.items,
      }))
    : legacyNavSections;

  const getSectionIcon = (sectionId: string) => {
    const icons: Record<string, ReactNode> = {
      "quick-access": <Zap className="w-3.5 h-3.5" />,
      courses: <BookOpen className="w-3.5 h-3.5" />,
      students: <Users className="w-3.5 h-3.5" />,
      analytics: <BarChart3 className="w-3.5 h-3.5" />,
      communication: <MessageCircle className="w-3.5 h-3.5" />,
      settings: <Settings className="w-3.5 h-3.5" />,
    };
    return icons[sectionId] || <Sparkles className="w-3.5 h-3.5" />;
  };

  // Render navigation items
  const renderNavItems = (items: NavItem[], collapsed = false) => {
    return items.map((item) => {
      const active = isActiveItem(item.to);
      return (
        <li key={item.to}>
          <Link
            to={item.to}
            onClick={() => setMobileNavOpen(false)}
            data-tooltip={item.label}
            aria-current={active ? "page" : undefined}
            aria-label={collapsed ? item.label : undefined}
            title={collapsed ? item.label : undefined}
            className={`student-nav-item flex items-center rounded-xl py-2.5 text-sm font-medium transition-all duration-200 ${collapsed ? "justify-center px-2.5" : "justify-between px-3"} ${active ? "active" : ""}`}
          >
            <span className={`flex items-center ${collapsed ? "justify-center" : "gap-3"}`}>
              <span className="grid h-5 w-5 place-items-center">{item.icon}</span>
              {!collapsed && item.label}
            </span>
            {!collapsed && item.badge != null && (
              <span className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold">
                {item.badge}
              </span>
            )}
          </Link>
          {item.dividerAfter && <div className="student-nav-divider" />}
        </li>
      );
    });
  };

  return (
    <div className="tutor-portal-shell min-h-screen">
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
            className="student-sidebar student-mobile-sidebar fixed inset-y-0 left-0 z-50 w-[85vw] max-w-[320px] border-r lg:hidden animate-in slide-in-from-left duration-300"
          >
            <div className="student-mobile-header flex items-center justify-end px-4 pt-4 pb-2">
              <button
                onClick={() => setMobileNavOpen(false)}
                className="student-mobile-close grid h-11 w-11 place-items-center rounded-xl border border-gray-200 text-gray-600 transition-colors hover:bg-white"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="student-sidebar-profile">
              <div className="student-sidebar-avatar-wrap">
                <div className="student-sidebar-avatar overflow-hidden">
                  <AvatarContent src={user?.avatar} initials={getUserInitials()} />
                </div>
                <Link
                  to="/tutor/settings"
                  onClick={() => setMobileNavOpen(false)}
                  className="student-avatar-edit"
                  aria-label="Edit profile"
                >
                  <Pencil aria-hidden="true" />
                </Link>
              </div>
              <div className="student-sidebar-name" title={getUserName()}>
                {getUserCountry() && (
                  <img
                    className="student-sidebar-country"
                    src={getUserCountry()}
                    alt=""
                    aria-label={user?.country}
                  />
                )}
                <span>{getUserName()}</span>
              </div>
            </div>

            <nav className="student-sidebar-nav max-h-[calc(100vh-14rem)] overflow-y-auto px-3 pb-4">
              {navSections.map((section) => (
                <div key={section.id} className="student-nav-section mt-3 first:mt-0">
                  {section.dividerBefore && <div className="student-nav-divider" />}
                  <ul className="space-y-0.5">{renderNavItems(section.items)}</ul>
                  {section.dividerAfter && <div className="student-nav-divider" />}
                </div>
              ))}
            </nav>

            {/* Mobile User Section */}
            <div className="student-sidebar-footer absolute bottom-0 left-0 right-0 border-t p-3">
              <button onClick={handleLogout} className="portal-sidebar-logout justify-center">
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Desktop Sidebar */}
      <aside
        className={`student-sidebar fixed inset-y-0 left-0 z-30 hidden border-r lg:flex lg:flex-col ${desktopNavCollapsed ? "w-[72px]" : "w-[280px]"}`}
      >
        <div
          className={`student-brand-row flex items-center pt-4 pb-3 ${desktopNavCollapsed ? "justify-center px-2" : "justify-end px-4"}`}
        >
          <button
            type="button"
            className="student-collapse-button is-student grid h-9 w-9 shrink-0 place-items-center rounded-xl border"
            onClick={() => setDesktopNavCollapsed((collapsed) => !collapsed)}
            aria-label={desktopNavCollapsed ? "Expand navigation" : "Collapse navigation"}
            title={desktopNavCollapsed ? "Expand navigation" : "Collapse navigation"}
          >
            {desktopNavCollapsed ? (
              <PanelLeftOpen className="h-[18px] w-[18px]" />
            ) : (
              <PanelLeftClose className="h-[18px] w-[18px]" />
            )}
          </button>
        </div>
        <div className={`student-sidebar-profile ${desktopNavCollapsed ? "is-collapsed" : ""}`}>
          <div className="student-sidebar-avatar-wrap">
            <div className="student-sidebar-avatar overflow-hidden">
              <AvatarContent src={user?.avatar} initials={getUserInitials()} />
            </div>
            <Link
              to="/tutor/settings"
              className="student-avatar-edit"
              aria-label="Edit profile"
              title="Edit profile"
            >
              <Pencil aria-hidden="true" />
            </Link>
          </div>
          {!desktopNavCollapsed && (
            <div className="student-sidebar-name" title={getUserName()}>
              {getUserCountry() && (
                <img
                  className="student-sidebar-country"
                  src={getUserCountry()}
                  alt=""
                  aria-label={user?.country}
                />
              )}
              <span>{getUserName()}</span>
            </div>
          )}
        </div>

        <nav className={`flex-1 overflow-y-auto pb-4 ${desktopNavCollapsed ? "px-2" : "px-3"}`}>
          {navSections.map((section) => (
            <div key={section.id} className="student-nav-section mt-4 first:mt-0">
              {section.dividerBefore && <div className="student-nav-divider" />}
              <ul className="space-y-0.5">{renderNavItems(section.items, desktopNavCollapsed)}</ul>
              {section.dividerAfter && <div className="student-nav-divider" />}
            </div>
          ))}
        </nav>

        {/* Desktop User Section with Dropup Menu */}
        <div
          className={`student-sidebar-footer relative border-t ${desktopNavCollapsed ? "p-2" : "p-3"}`}
        >
          <button
            type="button"
            onClick={handleLogout}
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
      <div className={desktopNavCollapsed ? "lg:pl-[72px]" : "lg:pl-[280px]"}>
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
                <AvatarContent src={user?.avatar} initials={getUserInitials()} />
              </button>
              {headerMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-border bg-card shadow-xl animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="border-b border-border bg-secondary/40 p-4">
                    <div className="flex items-center gap-3">
                      <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 text-sm font-semibold text-primary">
                        <AvatarContent src={user?.avatar} initials={getUserInitials()} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {getUserName()}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {getUserEmail() || getUserRole()}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="p-1.5">
                    <Link
                      to="/tutor/settings"
                      onClick={() => setHeaderMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground transition hover:bg-secondary"
                    >
                      <User className="h-4 w-4 text-muted-foreground" /> Profile & settings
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
            className={
              isTutorForum
                ? "tutor-forum-main"
                : "emerald-page-container student-mobile-main mx-auto min-h-[calc(100vh-4rem)] max-w-[1600px] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8 2xl:max-w-[1800px] 2xl:px-12"
            }
          >
            <Outlet />
          </main>
        </div>
        {/* Temporarily disabled; retain the placement for later.
        {!isTutorForum && !isTutorSettings && (
          <AdSenseSlot
            placement="in-content"
            className="mx-auto my-6 mb-24 w-full max-w-5xl px-3 sm:px-6 lg:mb-6 lg:px-8"
          />
        )}
        */}
        <EmeraldAndroidBottomNav
          items={[
            { label: "Home", href: "/tutor/dashboard", icon: <Home /> },
            { label: "Builder", href: "/tutor/builder", icon: <PlusSquare /> },
            { label: "Forum", href: "/tutor/forum", icon: <MessageCircle /> },
            { label: "Settings", href: "/tutor/settings", icon: <Settings /> },
          ]}
          activeHref={pathname}
          onNavigate={(href) => void navigate({ to: href })}
        />
        <Toaster />
      </div>
    </div>
  );
}
