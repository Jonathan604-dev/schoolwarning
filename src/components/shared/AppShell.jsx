import { useState, useEffect } from "react";
import Navbar from "./Navbar";
import Sidebar from "./Sidebar";

export default function AppShell({ navItems, subtitle, children }) {
  // Read initial collapsed state from localStorage for layout persistence
  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("sidebar-collapsed") === "true";
    }
    return false;
  });

  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // Close the mobile navigation drawer whenever page/route children update
  useEffect(() => {
    setIsMobileOpen(false);
  }, [children]);

  // Handle toggling and storing desktop collapsed state
  const handleToggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("sidebar-collapsed", String(next));
      return next;
    });
  };

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground overflow-x-hidden">
      {/* Fixed and Collapsible Sidebar */}
      <Sidebar 
        items={navItems} 
        isCollapsed={isCollapsed} 
        isMobileOpen={isMobileOpen}
        onToggleCollapse={handleToggleCollapse}
        onCloseMobile={() => setIsMobileOpen(false)}
      />

      {/* Main Content Area: dynamically padded to prevent overlapping the fixed sidebar */}
      <div 
        className={`flex min-h-screen flex-col min-w-0 flex-1 transition-all duration-300 ${
          isCollapsed ? "md:pl-20" : "md:pl-64 lg:pl-72"
        }`}
      >
        <Navbar 
          subtitle={subtitle} 
          onOpenMobile={() => setIsMobileOpen(true)}
        />
        <main className="flex-1 p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}