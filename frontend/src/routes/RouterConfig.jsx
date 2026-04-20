import React from 'react'
import { Routes, Route, useNavigate } from 'react-router-dom'
import Home      from '../pages/Home'
import WrapUsdc  from '../pages/WrapUsdc'
import Dashboard from '../pages/Dashboard'
import Payments  from '../pages/Payments'
import Employees from '../pages/Employees'
import LoginFlow from '../components/LoginFlow'
import Navbar    from '../components/Navbar'
import AppLayout from '../components/AppLayout'
import Invoices from '../pages/Invoices'

const PublicPage = ({ children }) => (
  <><Navbar /><div className="pt-16">{children}</div></>
);

const AuthPage = ({ children }) => (
  <AppLayout>{children}</AppLayout>
);

const RouterConfig = () => {
  const navigate = useNavigate();

  const handleAuthenticated = (user) => {
    window.dispatchEvent(new Event("cp:auth"));
    // Both roles go to /dashboard — the dashboard itself handles role-based views
    navigate("/dashboard");
  };

  return (
    <Routes>
      {/* Public */}
      <Route path="/"      element={<PublicPage><Home /></PublicPage>} />
      <Route path="/login" element={
        <PublicPage>
          <LoginFlow onAuthenticated={handleAuthenticated}/>
        </PublicPage>
      } />

      {/* Authenticated — sidebar layout */}
      <Route path="/dashboard" element={<AuthPage><Dashboard /></AuthPage>} />
      <Route path="/wrap"      element={<AuthPage><WrapUsdc /></AuthPage>} />
      <Route path="/payments"  element={<AuthPage><Payments /></AuthPage>} />
      <Route path="/employees" element={<AuthPage><Employees /></AuthPage>} />
      <Route path="/invoices" element={<AuthPage><Invoices /></AuthPage>} />
    </Routes>
  );
};

export default RouterConfig;