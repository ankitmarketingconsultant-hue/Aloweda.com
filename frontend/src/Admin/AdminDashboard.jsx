import { useState, useEffect } from 'react';
import { useNavigate, Outlet, Link, useLocation } from 'react-router-dom';
import './AdminDashboard.css';

const AdminDashboard = () => {
  const [userName, setUserName] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // Check if user is authenticated and is admin
    const verifyAdminAccess = async () => {
      const token = localStorage.getItem('token');
      const role = localStorage.getItem('userRole');
      const name = localStorage.getItem('userName');

      // First check: localStorage validation
      if (!token || role !== 'admin') {
        navigate('/admin/login');
        return;
      }

      // Second check: Verify token with backend API
      try {
        const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
        const response = await fetch(`${API_URL}/api/profile`, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          // Token is invalid or expired
          localStorage.removeItem('token');
          localStorage.removeItem('userRole');
          localStorage.removeItem('userName');
          navigate('/admin/login');
          return;
        }

        const data = await response.json();
        
        // Verify user actually has admin role in database
        if (!data.user || data.user.role !== 'admin') {
          // User is not admin - clear localStorage and redirect
          localStorage.removeItem('token');
          localStorage.removeItem('userRole');
          localStorage.removeItem('userName');
          alert('Access denied. Admin privileges required.');
          navigate('/');
          return;
        }

        // User is authenticated admin
        setUserName(data.user.name || 'Admin');
        
      } catch (error) {
        console.error('Admin verification failed:', error);
        navigate('/admin/login');
      }
    };

    verifyAdminAccess();
  }, [navigate]);

  const handleLogout = () => {
    // Clear all authentication keys
    localStorage.removeItem('token');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userName');
    localStorage.removeItem('aloweda_token');
    localStorage.removeItem('aloweda_user');
    navigate('/admin/login');
  };

  const isActive = (path) => {
    return location.pathname === path;
  };

  return (
    <div className="admin-dashboard">
      {/* Sidebar */}
      <aside className={`admin-sidebar ${isSidebarOpen ? 'open' : 'closed'}`}>
        <div className="sidebar-header">
          <h2>Aloweda Admin</h2>
          <button 
            className="sidebar-toggle"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          >
            {isSidebarOpen ? '✕' : '☰'}
          </button>
        </div>

        <nav className="sidebar-nav">
          <Link 
            to="/admin/dashboard" 
            className={`nav-item ${isActive('/admin/dashboard') ? 'active' : ''}`}
          >
            <span className="nav-icon">📊</span>
            {isSidebarOpen && <span className="nav-label">Analytics</span>}
          </Link>

          <Link 
            to="/admin/products" 
            className={`nav-item ${isActive('/admin/products') ? 'active' : ''}`}
          >
            <span className="nav-icon">📦</span>
            {isSidebarOpen && <span className="nav-label">Products</span>}
          </Link>

          <Link 
            to="/admin/orders" 
            className={`nav-item ${isActive('/admin/orders') ? 'active' : ''}`}
          >
            <span className="nav-icon">🛍️</span>
            {isSidebarOpen && <span className="nav-label">Orders</span>}
          </Link>

          <Link 
            to="/admin/users" 
            className={`nav-item ${isActive('/admin/users') ? 'active' : ''}`}
          >
            <span className="nav-icon">👥</span>
            {isSidebarOpen && <span className="nav-label">Users</span>}
          </Link>

          <Link 
            to="/admin/marketing" 
            className={`nav-item ${isActive('/admin/marketing') ? 'active' : ''}`}
          >
            <span className="nav-icon">📈</span>
            {isSidebarOpen && <span className="nav-label">Marketing</span>}
          </Link>

          <Link 
            to="/admin/gifting" 
            className={`nav-item ${isActive('/admin/gifting') ? 'active' : ''}`}
          >
            <span className="nav-icon">🎁</span>
            {isSidebarOpen && <span className="nav-label">Gift Enquiries</span>}
          </Link>

          <Link 
            to="/admin/coupons" 
            className={`nav-item ${isActive('/admin/coupons') ? 'active' : ''}`}
          >
            <span className="nav-icon">🎫</span>
            {isSidebarOpen && <span className="nav-label">Coupons</span>}
          </Link>

          <Link 
            to="/admin/visual-editor" 
            className={`nav-item ${isActive('/admin/visual-editor') ? 'active' : ''}`}
          >
            <span className="nav-icon">🎨</span>
            {isSidebarOpen && <span className="nav-label">Visual Editor</span>}
          </Link>
        </nav>

        <div className="sidebar-footer">
          <button className="logout-btn" onClick={handleLogout}>
            <span className="nav-icon">🚪</span>
            {isSidebarOpen && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="admin-main">
        <header className="admin-header">
          <button 
            className="mobile-menu-btn"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          >
            ☰
          </button>
          <div className="header-content">
            <h1>Dashboard</h1>
            <div className="admin-user-info">
              <span className="user-greeting">Welcome, {userName}</span>
              <div className="user-avatar">{userName.charAt(0).toUpperCase()}</div>
            </div>
          </div>
        </header>

        <div className="admin-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
