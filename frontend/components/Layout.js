import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";

const SIDEBAR_WIDTH = "250px";
const HEADER_HEIGHT = "60px";

export default function Layout({ children, user, onLogout }) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const navItems = [
    { label: "Dashboard", href: "/dashboard", icon: "D" },
    { label: "Automations", href: "/automations", icon: "A" },
    { label: "AI Builder", href: "/ai-automation", icon: "AI" },
    { label: "Logs", href: "/logs", icon: "L" },
    { label: "WhatsApp", href: "/settings/whatsapp", icon: "W" },
    { label: "Pricing", href: "/pricing", icon: "$" },
    { label: "Profile", href: "/profile", icon: "P" },
  ];

  const isActive = (href) => router.pathname === href;

  return (
    <div style={{ display: "flex", height: "100vh", flexDirection: "column" }}>
      {/* Header */}
      <header
        style={{
          height: HEADER_HEIGHT,
          backgroundColor: "#2c3e50",
          color: "white",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingLeft: "1.5rem",
          paddingRight: "1.5rem",
          boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            style={{
              background: "none",
              border: "none",
              color: "white",
              cursor: "pointer",
              fontSize: "1.5rem",
            }}
          >
            Menu
          </button>
          <h1 style={{ margin: 0, fontSize: "1.5rem" }}>Automation SaaS</h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "1.5rem" }}>
          <span
            style={{
              fontSize: "0.75rem",
              padding: "0.25rem 0.5rem",
              border: "1px solid rgba(255,255,255,0.35)",
              borderRadius: "4px",
              textTransform: "uppercase",
            }}
          >
            {user?.plan || "free"}
          </span>
          <span style={{ fontSize: "0.9rem" }}>{user?.email}</span>
          <button
            onClick={onLogout}
            style={{
              padding: "0.5rem 1rem",
              backgroundColor: "#e74c3c",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
              fontSize: "0.9rem",
            }}
          >
            Logout
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Sidebar */}
        <aside
          style={{
            width: sidebarOpen ? SIDEBAR_WIDTH : "0",
            backgroundColor: "#34495e",
            color: "white",
            transition: "width 0.3s ease",
            overflow: "hidden",
            borderRight: "1px solid #2c3e50",
          }}
        >
          <nav style={{ padding: "1.5rem 0" }}>
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "1rem",
                  padding: "1rem 1.5rem",
                  color: isActive(item.href) ? "#3498db" : "white",
                  textDecoration: "none",
                  backgroundColor: isActive(item.href)
                    ? "#2c3e50"
                    : "transparent",
                  borderLeft: isActive(item.href)
                    ? "4px solid #3498db"
                    : "4px solid transparent",
                  cursor: "pointer",
                  transition: "all 0.2s",
                  fontSize: "1rem",
                }}
                onMouseEnter={(e) => {
                  if (!isActive(item.href)) {
                    e.currentTarget.style.backgroundColor = "#2c3e50";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive(item.href)) {
                    e.currentTarget.style.backgroundColor = "transparent";
                  }
                }}
              >
                <span>{item.icon}</span>
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>

        {/* Main Content Area */}
        <main
          style={{
            flex: 1,
            overflowY: "auto",
            backgroundColor: "#ecf0f1",
            padding: "2rem",
          }}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
