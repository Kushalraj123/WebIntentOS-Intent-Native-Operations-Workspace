import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { CommandCenterPage } from './pages/CommandCenterPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProductsPage } from './pages/ProductsPage';
import { CustomersPage } from './pages/CustomersPage';
import { OrdersPage } from './pages/OrdersPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { InventoryPage } from './pages/InventoryPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ReportsPage } from './pages/ReportsPage';
import { WorkflowMonitorPage } from './pages/WorkflowMonitorPage';
import { ActionHistoryPage } from './pages/ActionHistoryPage';
import { UsersPage } from './pages/UsersPage';
import { PermissionsPage } from './pages/PermissionsPage';
import { SettingsPage } from './pages/SettingsPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-obsidian-950 text-slate-300 flex items-center justify-center text-sm">
        Initializing WebIntentOS...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const RootRoute: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-obsidian-950 text-slate-300 flex items-center justify-center text-sm">
        Initializing WebIntentOS...
      </div>
    );
  }
  if (!user) return <LandingPage />;
  return <Layout />;
};

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/welcome" element={<LandingPage />} />
          <Route path="/" element={<RootRoute />}>
            <Route index element={<CommandCenterPage />} />
            <Route path="dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            <Route path="products" element={<ProtectedRoute><ProductsPage /></ProtectedRoute>} />
            <Route path="customers" element={<ProtectedRoute><CustomersPage /></ProtectedRoute>} />
            <Route path="orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
            <Route path="payments" element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
            <Route path="inventory" element={<ProtectedRoute><InventoryPage /></ProtectedRoute>} />
            <Route path="analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
            <Route path="reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
            <Route path="workflows" element={<ProtectedRoute><WorkflowMonitorPage /></ProtectedRoute>} />
            <Route path="history" element={<ProtectedRoute><ActionHistoryPage /></ProtectedRoute>} />
            <Route path="users" element={<ProtectedRoute><UsersPage /></ProtectedRoute>} />
            <Route path="permissions" element={<ProtectedRoute><PermissionsPage /></ProtectedRoute>} />
            <Route path="settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
