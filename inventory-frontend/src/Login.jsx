import { useState } from 'react';
import axios from 'axios';

const Login = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const API_URL = 'http://localhost/PCPE-Inventory-Management-System/api/auth.php';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await axios.post(API_URL, {
        username,
        password
      }, {
        withCredentials: true
      });

      if (response.data.success) {
        // Store user data and token in localStorage
        localStorage.setItem('authToken', response.data.token);
        localStorage.setItem('userData', JSON.stringify(response.data.user));
        
        // Call the callback to update App state
        onLoginSuccess(response.data.user);
      }
    } catch (error) {
      const errorMessage = error.response?.data?.error || 'Login failed. Please try again.';
      setError(errorMessage);
      console.error('Login error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-wrapper">
        {/* Left side - Branding */}
        <div className="login-branding">
          <div className="branding-content">
            <img src="/logo.png" alt="BISU Logo" className="login-logo" />
            <h1>BISU CANDIJAY CAMPUS</h1>
            <p>Physical Count of Property & Equipment</p>
            <p className="subtitle">Inventory Management System</p>
          </div>
        </div>

        {/* Right side - Login Form */}
        <div className="login-form-section">
          <div className="login-form-card">
            <h2>Welcome Back</h2>
            <p className="login-subtitle">Sign in to your account</p>

            {error && (
              <div className="login-error-message">
                <i className="fas fa-exclamation-circle"></i>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              {/* Username Field */}
              <div className="form-group">
                <label htmlFor="username">Username</label>
                <div className="input-wrapper">
                  <i className="fas fa-user"></i>
                  <input
                    id="username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    disabled={loading}
                    required
                  />
                </div>
              </div>

              {/* Password Field */}
              <div className="form-group">
                <label htmlFor="password">Password</label>
                <div className="input-wrapper">
                  <i className="fas fa-lock"></i>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    disabled={loading}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    tabIndex="-1"
                  >
                    <i className={`fas fa-eye${showPassword ? '' : '-slash'}`}></i>
                  </button>
                </div>
              </div>

              {/* Remember Me (Optional) */}
              <div className="form-options">
                <label className="remember-me">
                  <input type="checkbox" />
                  <span>Remember me</span>
                </label>
                <a href="#" className="forgot-password">Forgot password?</a>
              </div>

              {/* Login Button */}
              <button
                type="submit"
                className="login-button"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    <span>Loging in...</span>
                  </>
                ) : (
                  <>
                    <span>Log In</span>
                    <i className="fas fa-arrow-right"></i>
                  </>
                )}
              </button>

              {/* Demo Credentials */}
              <div className="demo-credentials">
                <p>Demo Accounts:</p>
                <code>Username: juan_custodian (Property Custodian)</code>
                <code>Password: password123</code>
                <hr style={{ margin: '10px 0', borderColor: '#ddd' }} />
                <code>Username: maria_clara (End User)</code>
                <code>Password: password123</code>
              </div>
            </form>
          </div>

          {/* Footer */}
          <div className="login-footer">
            <p>&copy; 2024 - 2026 BISU Candijay Campus. All rights reserved.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
