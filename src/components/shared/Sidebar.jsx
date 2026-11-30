import { NavLink } from "react-router-dom";
import Logo from "./Logo";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export default function Sidebar({ items, isCollapsed, isMobileOpen, onToggleCollapse, onCloseMobile }) {
  return (
    <>
      {/* Mobile Drawer Backdrop Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Component */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-card transition-all duration-300 ${isMobileOpen
            ? "translate-x-0 w-64"
            : "-translate-x-full md:translate-x-0"
          } ${isCollapsed ? "md:w-20" : "md:w-64 lg:w-72"
          }`}
      >
        <div className="h-1 w-full bg-gradient-to-r from-primary via-secondary to-primary shrink-0" />
        {/* Desktop Absolute Floating Collapse Toggle */}
        <button
          onClick={onToggleCollapse}
          className="absolute -right-3 top-5 z-50 hidden md:flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground shadow-sm transition-transform hover:scale-105 active:scale-95"
          aria-label={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
          {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
        </button>

        {/* Header containing Logo & close controls */}
        <div className={`flex items-center border-b border-border px-5 justify-between shrink-0 transition-all duration-300 ${isCollapsed && !isMobileOpen ? "h-16 py-2" : "py-3"
          }`}>
          <Logo isCollapsed={isCollapsed && !isMobileOpen} />

          {/* Mobile Close Button */}
          {isMobileOpen && (
            <button
              onClick={onCloseMobile}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
              aria-label="Close Mobile Menu"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Scrollable Navigation List */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg py-2.5 text-sm font-medium transition-colors ${isCollapsed && !isMobileOpen ? "justify-center px-0 md:px-0" : "px-3"
                } ${isActive
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`
              }
              title={isCollapsed && !isMobileOpen ? item.label : undefined}
            >
              <item.icon className="h-5 w-5 shrink-0" />
              <span className={`transition-all duration-300 ${isCollapsed && !isMobileOpen ? "md:hidden" : "block"
                }`}>
                {item.label}
              </span>
            </NavLink>
          ))}
        </nav>

        {/* Footer copyright */}
        <div className={`border-t border-border p-4 text-[10px] uppercase tracking-widest text-muted-foreground transition-all duration-300 text-center shrink-0 ${isCollapsed && !isMobileOpen ? "md:hidden" : "block"
          }`}>
          © {new Date().getFullYear()} G.S NYAGATARE
        </div>
      </aside>
    </>
  );
}