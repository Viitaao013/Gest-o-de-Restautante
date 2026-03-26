import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ClientMenu from './pages/ClientMenu';
import KitchenDisplay from './pages/KitchenDisplay';
import WaiterPanel from './pages/WaiterPanel';
import CashierPanel from './pages/CashierPanel';
import AdminDashboard from './pages/AdminDashboard';
import Login from './pages/Login';

const ProtectedRoute = ({ children, allowedRoles }: { children: React.ReactNode, allowedRoles?: string[] }) => {
  const { user, loading } = useAuth();

  if (loading) return <div className="flex h-screen items-center justify-center">Carregando...</div>;
  if (!user) return <Navigate to="/login" />;
  
  // Allow users without a role to access admin to setup their restaurant
  if (!user.role && allowedRoles?.includes('admin')) {
    return <>{children}</>;
  }

  if (allowedRoles && user.role && !allowedRoles.includes(user.role)) {
    return <div className="flex h-screen items-center justify-center">Acesso negado.</div>;
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/" element={<Navigate to="/login" />} />
          <Route path="/login" element={<Login />} />
          
          {/* Client Route - No Auth Required */}
          <Route path="/menu/:restaurantId/:tableId" element={<ClientMenu />} />

          {/* Protected Routes */}
          <Route path="/kitchen" element={
            <ProtectedRoute allowedRoles={['admin', 'kitchen']}>
              <KitchenDisplay />
            </ProtectedRoute>
          } />
          <Route path="/waiter" element={
            <ProtectedRoute allowedRoles={['admin', 'waiter']}>
              <WaiterPanel />
            </ProtectedRoute>
          } />
          <Route path="/cashier" element={
            <ProtectedRoute allowedRoles={['admin', 'cashier']}>
              <CashierPanel />
            </ProtectedRoute>
          } />
          <Route path="/admin/*" element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          } />
        </Routes>
      </Router>
    </AuthProvider>
  );
}
