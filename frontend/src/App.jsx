
import { useCallback, useEffect, useMemo, useState } from 'react';
import './App.css';
import Login from './Login.jsx';

const API_URL = '/api/tasks';
const STAFF_API_URL = '/api/admin/staff';

async function getCsrfToken() {
  const response = await fetch('/api/auth/csrf', {
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error(`Unable to get CSRF token (${response.status})`);
  }

  const data = await response.json();
  return data.token;
}

const EMPTY_FORM = {
  patientReference: '',
  taskTitle: '',
  description: '',
  priority: 'MEDIUM',
  status: 'PENDING',
  dueDate: '',
  referralRequired: false,
};

const EMPTY_STAFF_FORM = {
  fullName: '',
  email: '',
  password: '',
  role: 'DOCTOR',
};

const STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];

const STAFF_ROLES = [
  { value: 'DOCTOR', label: 'Doctor' },
  { value: 'COORDINATOR', label: 'Care Coordinator' },
  { value: 'SCHEDULER', label: 'Scheduler' },
  { value: 'REFERRAL_STAFF', label: 'Referral Staff' },
  { value: 'ADMIN', label: 'Admin' },
];

function formatDate(date) {
  if (!date) return '—';

  return new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatStatus(status) {
  return (status || 'UNKNOWN')
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function App() {
  // Authentication
  const [staff, setStaff] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Task data and request states
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Task form
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  // Navigation and filters
  const [activePage, setActivePage] = useState('dashboard');
  const [cardFilter, setCardFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');

  // Admin staff management
  const [staffMembers, setStaffMembers] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffForm, setStaffForm] = useState({ ...EMPTY_STAFF_FORM });

  // Load tasks from the authenticated API.
  const loadTasks = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError('');

    try {
      const response = await fetch(API_URL, {
        credentials: 'include',
      });

      if (response.status === 401 || response.status === 403) {
        throw new Error(
          'Your session is unavailable or you do not have permission to view tasks.'
        );
      }

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`);
      }

      const data = await response.json();
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Unable to load tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Load staff accounts. Backend authorization remains authoritative.
  const loadStaffMembers = useCallback(async () => {
    if (staff?.role !== 'ADMIN') return;

    setStaffLoading(true);
    setError('');

    try {
      const response = await fetch(STAFF_API_URL, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(
          response.status === 403
            ? 'Only administrators can manage staff accounts.'
            : `Unable to load staff accounts (${response.status}).`
        );
      }

      const data = await response.json();

      // Supports a normal JSON array and PowerShell-style wrapped arrays.
      const members = Array.isArray(data)
        ? data
        : Array.isArray(data.value)
          ? data.value
          : [];

      setStaffMembers(members);
    } catch (err) {
      setError(err.message || 'Unable to load staff accounts.');
    } finally {
      setStaffLoading(false);
    }
  }, [staff]);

  // Restore the existing server-side session on startup.
  useEffect(() => {
    let cancelled = false;

    async function checkSession() {
      try {
        const response = await fetch('/api/auth/me', {
          credentials: 'include',
        });

        if (!response.ok) {
          if (!cancelled) setStaff(null);
          return;
        }

        const data = await response.json();

        if (!cancelled) setStaff(data.staff);
      } catch {
        if (!cancelled) {
          setStaff(null);
          setLoginError(
            'Cannot connect to CareGap. Check that the backend is running.'
          );
        }
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    }

    checkSession();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load tasks after authentication.
  useEffect(() => {
    if (staff) {
      loadTasks();
    } else if (!authChecking) {
      setTasks([]);
      setLoading(false);
    }
  }, [staff, authChecking, loadTasks]);

  // Load staff records when an administrator opens staff management.
  useEffect(() => {
    if (staff?.role === 'ADMIN' && activePage === 'staff') {
      loadStaffMembers();
    }
  }, [staff, activePage, loadStaffMembers]);

  // Sign in.


  async function handleLogin(email, password) {
    setLoginLoading(true);
    setLoginError('');

    try {
      // Step 1: Fetch a CSRF token.
      const csrfResponse = await fetch('/api/auth/csrf', {
        credentials: 'include',
      });

      if (!csrfResponse.ok) {
        throw new Error(
          `Unable to obtain security token (${csrfResponse.status})`
        );
      }

      const csrfData = await csrfResponse.json();

      // Step 2: Send the token with login.
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-XSRF-TOKEN': csrfData.token,
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error ||
          data.message ||
          `Sign-in failed (${response.status})`
        );
      }

      const profile = data.staff ?? data;

      if (
        !profile ||
        !profile.email ||
        !profile.role ||
        !profile.fullName
      ) {
        throw new Error(
          'Login succeeded, but the server returned an unexpected staff profile.'
        );
      }

      setStaff(profile);
      setActivePage('dashboard');
      setLoginError('');
      setError('');
      setNotice('');
    } catch (err) {
      setLoginError(
        err.message || 'Unable to sign in. Please try again.'
      );
    } finally {
      setLoginLoading(false);
    }
  }



  // Today's local date, formatted as YYYY-MM-DD.
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');

  // Dashboard statistics.
  const counts = useMemo(() => {
    const activeTasks = tasks.filter(
      (task) => task.status !== 'CANCELLED'
    );

    return {
      Pending: tasks.filter(
        (task) => task.status === 'PENDING'
      ).length,

      'In Progress': tasks.filter(
        (task) => task.status === 'IN_PROGRESS'
      ).length,

      Completed: tasks.filter(
        (task) => task.status === 'COMPLETED'
      ).length,

      Overdue: activeTasks.filter(
        (task) =>
          task.status !== 'COMPLETED' &&
          task.dueDate &&
          task.dueDate < today
      ).length,
    };
  }, [tasks, today]);

  // Search and filters for tasks.
  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();

    return tasks.filter((task) => {
      const matchesSearch = [
        task.patientReference,
        task.taskTitle,
        task.description,
      ].some((value) =>
        (value || '').toLowerCase().includes(query)
      );

      const matchesStatus =
        statusFilter === 'ALL' || task.status === statusFilter;

      const matchesPriority =
        priorityFilter === 'ALL' || task.priority === priorityFilter;

      const matchesCard =
        cardFilter === 'ALL' ||
        (cardFilter === 'OVERDUE'
          ? task.status !== 'COMPLETED' &&
          task.status !== 'CANCELLED' &&
          Boolean(task.dueDate) &&
          task.dueDate < today
          : task.status === cardFilter);

      const matchesPage =
        activePage !== 'referrals' || task.referralRequired === true;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesPriority &&
        matchesCard &&
        matchesPage
      );
    });
  }, [
    tasks,
    search,
    statusFilter,
    priorityFilter,
    cardFilter,
    activePage,
    today,
  ]);

  // Create a staff account through the protected backend API.
  async function handleCreateStaff(event) {
    event.preventDefault();

    if (staff?.role !== 'ADMIN') {
      setError('Only administrators can create staff accounts.');
      return;
    }

    setStaffSaving(true);
    setError('');
    setNotice('');

    try {
      const csrfToken = await getCsrfToken();

      const response = await fetch(STAFF_API_URL, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-XSRF-TOKEN': csrfToken,
        },
        body: JSON.stringify({
          fullName: staffForm.fullName.trim(),
          email: staffForm.email.trim(),
          password: staffForm.password,
          role: staffForm.role,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error || `Staff creation failed (${response.status}).`
        );
      }

      setStaffForm({ ...EMPTY_STAFF_FORM });
      setNotice(
        data.message || 'Staff account created successfully.'
      );

      await loadStaffMembers();
    } catch (err) {
      setError(err.message || 'Unable to create staff account.');
    } finally {
      setStaffSaving(false);
    }
  }

  function navigateTo(page) {
    setActivePage(page);
    setCardFilter('ALL');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setSearch('');
    setError('');
    setNotice('');
    setFormOpen(false);
  }

  function openCreateForm() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setError('');
    setNotice('');
    setFormOpen(true);
  }

  function openEditForm(task) {
    setEditingId(task.id);

    setForm({
      patientReference: task.patientReference || '',
      taskTitle: task.taskTitle || '',
      description: task.description || '',
      priority: task.priority || 'MEDIUM',
      status: task.status || 'PENDING',
      dueDate: task.dueDate || '',
      referralRequired: Boolean(task.referralRequired),
    });

    setError('');
    setNotice('');
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
  }

  function handleChange(event) {
    const { name, value, type, checked } = event.target;

    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }));
  }

  // Create or update a task.
  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    const payload = {
      ...form,
      patientReference: form.patientReference.trim(),
      taskTitle: form.taskTitle.trim(),
      description: form.description.trim(),
      dueDate: form.dueDate || null,
    };

    try {
      const csrfToken = await getCsrfToken();

      const response = await fetch(
        editingId !== null ? `${API_URL}/${editingId}` : API_URL,
        {
          method: editingId !== null ? 'PUT' : 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-XSRF-TOKEN': csrfToken,
          },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const message = await response.text();
        throw new Error(
          message || `Request failed (${response.status})`
        );
      }

      const wasEditing = editingId !== null;

      closeForm();

      setNotice(
        wasEditing
          ? 'Task updated successfully.'
          : 'Task created successfully.'
      );

      await loadTasks(false);
    } catch (err) {
      setError(err.message || 'Could not save the task.');
    } finally {
      setSaving(false);
    }
  }

  // Delete a task permanently.
  async function handleDeleteTask(task) {
    const confirmed = window.confirm(
      `Delete task "${task.taskTitle}" permanently?`
    );

    if (!confirmed) return;

    setError('');
    setNotice('');

    try {
      const csrfToken = await getCsrfToken();

      const response = await fetch(`${API_URL}/${task.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'X-XSRF-TOKEN': csrfToken,
        },
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(
          message || `Request failed (${response.status})`
        );
      }

      setNotice('Task deleted successfully.');
      await loadTasks(false);
    } catch (err) {
      setError(err.message || 'Could not delete the task.');
    }
  }

  // Remove a staff member.
  async function handleRemoveStaff(member) {
    const confirmed = window.confirm(
      `Remove staff account for ${member.fullName} (${member.email})?`
    );

    if (!confirmed) return;

    setError('');
    setNotice('');

    try {
      const csrfToken = await getCsrfToken();

      const response = await fetch(`${STAFF_API_URL}/${member.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'X-XSRF-TOKEN': csrfToken,
        },
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error || `Staff removal failed (${response.status}).`
        );
      }

      setNotice(data.message || 'Staff account removed successfully.');
      await loadStaffMembers();
    } catch (err) {
      setError(err.message || 'Unable to remove staff account.');
    }
  }

  // Logout through the backend.
  async function handleLogout() {
    setError('');
    setNotice('');

    try {
      const csrfToken = await getCsrfToken();

      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-XSRF-TOKEN': csrfToken,
        },
      });

      if (!response.ok) {
        setError(
          `Logout failed (${response.status}). Please try again.`
        );
        return;
      }

      setStaff(null);
      setTasks([]);
      setStaffMembers([]);
      setFormOpen(false);
      setActivePage('dashboard');
      setCardFilter('ALL');
      setSearch('');
    } catch (err) {
      setError(
        err.message || 'Unable to contact the server to log out.'
      );
    }
  }

  if (authChecking) {
    return (
      <main className="login-page">
        <p>Checking your CareGap session…</p>
      </main>
    );
  }

  if (!staff) {
    return (
      <Login
        onLogin={handleLogin}
        loading={loginLoading}
        error={loginError}
      />
    );
  }

  const isAdmin = staff.role === 'ADMIN';

  const pageTitle = {
    dashboard: 'Dashboard',
    tasks: 'Follow-up Tasks',
    referrals: 'Referrals',
    staff: 'Staff Management',
  }[activePage] || 'Dashboard';

  const pageDescription = {
    dashboard: 'Monitor follow-ups and close gaps in care.',
    tasks: 'Search, filter, and manage follow-up tasks.',
    referrals: 'Review tasks flagged as requiring a referral.',
    staff: 'Create staff accounts and view registered stakeholders.',
  }[activePage] || '';

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>♥ CareGap</h2>
        <p className="sidebar-subtitle">CARE COORDINATION</p>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <button
            type="button"
            className={`nav ${activePage === 'dashboard' ? 'active' : ''}`}
            onClick={() => navigateTo('dashboard')}
          >
            <span>▦</span> Dashboard
          </button>

          <button
            type="button"
            className={`nav ${activePage === 'tasks' ? 'active' : ''}`}
            onClick={() => navigateTo('tasks')}
          >
            <span>☷</span> Follow-up Tasks
          </button>

          <button
            type="button"
            className={`nav ${activePage === 'referrals' ? 'active' : ''}`}
            onClick={() => navigateTo('referrals')}
          >
            <span>↗</span> Referrals
          </button>

          {isAdmin && (
            <button
              type="button"
              className={`nav ${activePage === 'staff' ? 'active' : ''}`}
              onClick={() => navigateTo('staff')}
            >
              <span>♙</span> Staff Management
            </button>
          )}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="connection-dot" />
            API connection
          </div>

          <div className="sidebar-user">
            <div className="user-avatar">
              {(staff.fullName || 'U').charAt(0).toUpperCase()}
            </div>

            <div className="user-details">
              <strong>{staff.fullName}</strong>
              <span>{formatStatus(staff.role)}</span>
            </div>
          </div>

          <button
            type="button"
            className="logout-btn"
            onClick={handleLogout}
          >
            ↪ Sign out
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">CARE COORDINATION PLATFORM</p>
            <h1>{pageTitle}</h1>
            <p className="muted">{pageDescription}</p>
          </div>

          <div className="topbar-actions">
            <span className="staff-chip">
              {staff.fullName} · {formatStatus(staff.role)}
            </span>

            {activePage !== 'referrals' &&
              activePage !== 'staff' && (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={openCreateForm}
                >
                  + Add task
                </button>
              )}
          </div>
        </header>

        {activePage === 'dashboard' && (
          <section className="stats">
            {[
              { label: 'Pending', color: 'orange', filter: 'PENDING' },
              { label: 'In Progress', color: 'blue', filter: 'IN_PROGRESS' },
              { label: 'Completed', color: 'green', filter: 'COMPLETED' },
              { label: 'Overdue', color: 'red', filter: 'OVERDUE' },
            ].map((stat) => (
              <button
                type="button"
                className={`card stat-card ${cardFilter === stat.filter ? 'selected' : ''
                  }`}
                key={stat.label}
                onClick={() => {
                  setActivePage('tasks');
                  setCardFilter(stat.filter);
                  setStatusFilter('ALL');
                  setPriorityFilter('ALL');
                }}
              >
                <span className={`dot ${stat.color}`} />
                <p className="muted">{stat.label} tasks</p>
                <h2>{counts[stat.label]}</h2>
                <span className="stat-hint">View tasks →</span>
              </button>
            ))}
          </section>
        )}

        {error && (
          <div className="alert error-alert" role="alert">
            <strong>Something went wrong:</strong> {error}
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                if (activePage === 'staff') {
                  loadStaffMembers();
                } else {
                  loadTasks();
                }
              }}
            >
              Retry
            </button>
          </div>
        )}

        {notice && (
          <div className="alert success-alert" role="status">
            {notice}
            <button
              type="button"
              className="alert-close"
              onClick={() => setNotice('')}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}

        {activePage === 'staff' ? (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Create stakeholder account</h2>
                <p className="muted">
                  Register a team member in the shared CareGap system.
                </p>
              </div>

              <button
                type="button"
                className="secondary-btn"
                onClick={loadStaffMembers}
                disabled={staffLoading}
              >
                {staffLoading ? 'Refreshing…' : '↻ Refresh staff'}
              </button>
            </div>

            <form onSubmit={handleCreateStaff}>
              <div className="form-grid">
                <label>
                  Full name *
                  <input
                    type="text"
                    value={staffForm.fullName}
                    onChange={(event) =>
                      setStaffForm((current) => ({
                        ...current,
                        fullName: event.target.value,
                      }))
                    }
                    maxLength={150}
                    autoComplete="name"
                    required
                  />
                </label>

                <label>
                  Email address *
                  <input
                    type="email"
                    value={staffForm.email}
                    onChange={(event) =>
                      setStaffForm((current) => ({
                        ...current,
                        email: event.target.value,
                      }))
                    }
                    maxLength={255}
                    autoComplete="email"
                    required
                  />
                </label>

                <label>
                  Temporary password * (minimum 12 characters)
                  <input
                    type="password"
                    value={staffForm.password}
                    onChange={(event) =>
                      setStaffForm((current) => ({
                        ...current,
                        password: event.target.value,
                      }))
                    }
                    minLength={12}
                    autoComplete="new-password"
                    required
                  />
                </label>

                <label>
                  Stakeholder role *
                  <select
                    value={staffForm.role}
                    onChange={(event) =>
                      setStaffForm((current) => ({
                        ...current,
                        role: event.target.value,
                      }))
                    }
                    required
                  >
                    {STAFF_ROLES.map((role) => (
                      <option key={role.value} value={role.value}>
                        {role.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="form-actions">
                <button
                  type="submit"
                  className="primary-btn"
                  disabled={staffSaving}
                >
                  {staffSaving
                    ? 'Creating account…'
                    : 'Create staff account'}
                </button>
              </div>
            </form>

            <div className="panel-heading" style={{ marginTop: '2rem' }}>
              <div>
                <h2>Registered stakeholders</h2>
                <p className="muted">
                  Staff records returned by the CareGap API.
                </p>
              </div>
            </div>

            {staffLoading ? (
              <p className="empty-state">Loading staff accounts…</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffMembers.map((member) => (
                      <tr key={member.id}>
                        <td><strong>{member.fullName}</strong></td>
                        <td>{member.email}</td>
                        <td>
                          <span className="status in-progress">
                            {formatStatus(member.role)}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="small-btn danger-btn"
                            onClick={() => handleRemoveStaff(member)}
                            disabled={member.email === staff.email}
                            title={member.email === staff.email ? "You cannot remove your own account while signed in" : "Remove staff member"}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}

                    {staffMembers.length === 0 && (
                      <tr>
                        <td colSpan={3} className="empty-state">
                          No staff accounts loaded. Use Refresh staff to retry.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <p className="footnote">
              Use synthetic data for demonstrations. Never share or reuse
              passwords between staff accounts.
            </p>
          </section>
        ) : (
          <>
            {formOpen && activePage !== 'referrals' && (
              <section className="panel form-panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      {editingId !== null
                        ? 'Edit task'
                        : 'Create follow-up task'}
                    </h2>
                    <p className="muted">
                      Use synthetic patient references for this prototype.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={closeForm}
                  >
                    Close
                  </button>
                </div>

                <form onSubmit={handleSubmit}>
                  <div className="form-grid">
                    <label>
                      Patient reference *
                      <input
                        name="patientReference"
                        value={form.patientReference}
                        onChange={handleChange}
                        placeholder="e.g. DEMO-003"
                        maxLength={50}
                        required
                      />
                    </label>

                    <label>
                      Task title *
                      <input
                        name="taskTitle"
                        value={form.taskTitle}
                        onChange={handleChange}
                        placeholder="e.g. Schedule follow-up"
                        maxLength={200}
                        required
                      />
                    </label>

                    <label className="full-width">
                      Description
                      <textarea
                        name="description"
                        value={form.description}
                        onChange={handleChange}
                        placeholder="Add task details…"
                        rows={3}
                      />
                    </label>

                    <label>
                      Priority
                      <select
                        name="priority"
                        value={form.priority}
                        onChange={handleChange}
                      >
                        {PRIORITIES.map((priority) => (
                          <option key={priority} value={priority}>
                            {priority}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Status
                      <select
                        name="status"
                        value={form.status}
                        onChange={handleChange}
                      >
                        {STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {formatStatus(status)}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Due date
                      <input
                        type="date"
                        name="dueDate"
                        value={form.dueDate}
                        onChange={handleChange}
                      />
                    </label>

                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        name="referralRequired"
                        checked={form.referralRequired}
                        onChange={handleChange}
                      />
                      Referral required
                    </label>
                  </div>

                  <div className="form-actions">
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={closeForm}
                    >
                      Discard
                    </button>

                    <button
                      type="submit"
                      className="primary-btn"
                      disabled={saving}
                    >
                      {saving
                        ? 'Saving…'
                        : editingId !== null
                          ? 'Save changes'
                          : 'Create task'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    {activePage === 'referrals'
                      ? 'Referral-required tasks'
                      : activePage === 'dashboard'
                        ? 'Follow-up overview'
                        : 'Manage follow-up tasks'}
                  </h2>

                  <p className="muted">
                    {activePage === 'referrals'
                      ? 'Tasks currently marked as requiring a referral.'
                      : 'Task data loaded from the CareGap API.'}
                  </p>
                </div>

                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => loadTasks()}
                  disabled={loading}
                >
                  ↻ Refresh
                </button>
              </div>

              <div className="filters">
                <input
                  className="search-input"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search patient or task…"
                  aria-label="Search tasks"
                />

                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  aria-label="Filter by status"
                >
                  <option value="ALL">All statuses</option>
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {formatStatus(status)}
                    </option>
                  ))}
                </select>

                <select
                  value={priorityFilter}
                  onChange={(event) => setPriorityFilter(event.target.value)}
                  aria-label="Filter by priority"
                >
                  <option value="ALL">All priorities</option>
                  {PRIORITIES.map((priority) => (
                    <option key={priority} value={priority}>
                      {priority}
                    </option>
                  ))}
                </select>
              </div>

              {loading && (
                <p className="empty-state">Loading tasks from the server…</p>
              )}

              {!loading && !error && (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Patient reference</th>
                        <th>Task</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Due date</th>
                        <th>Referral</th>
                        {activePage !== 'referrals' && <th>Actions</th>}
                      </tr>
                    </thead>

                    <tbody>
                      {filteredTasks.map((task) => (
                        <tr key={task.id}>
                          <td>{task.patientReference}</td>

                          <td>
                            <strong>{task.taskTitle}</strong>
                            {task.description && (
                              <p className="task-description">
                                {task.description}
                              </p>
                            )}
                          </td>

                          <td>
                            <span
                              className={`priority ${(task.priority || '').toLowerCase()}`}
                            >
                              {task.priority || '—'}
                            </span>
                          </td>

                          <td>
                            <span
                              className={`status ${(task.status || '')
                                .toLowerCase()
                                .replaceAll('_', '-')}`}
                            >
                              {formatStatus(task.status)}
                            </span>
                          </td>

                          <td>{formatDate(task.dueDate)}</td>

                          <td>
                            <span
                              className={
                                task.referralRequired
                                  ? 'referral-yes'
                                  : 'referral-no'
                              }
                            >
                              {task.referralRequired ? 'Required' : 'No'}
                            </span>
                          </td>

                          {activePage !== 'referrals' && (
                            <td>
                              <div className="action-buttons">
                                <button
                                  type="button"
                                  className="small-btn"
                                  onClick={() => openEditForm(task)}
                                >
                                  Edit
                                </button>

                                <button
                                  type="button"
                                  className="small-btn danger-btn"
                                  onClick={() => handleDeleteTask(task)}
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}

                      {filteredTasks.length === 0 && (
                        <tr>
                          <td
                            colSpan={activePage === 'referrals' ? 6 : 7}
                            className="empty-state"
                          >
                            {activePage === 'referrals'
                              ? 'No referral-required tasks match these filters.'
                              : tasks.length === 0
                                ? 'No tasks yet. Create your first follow-up task.'
                                : 'No tasks match these search filters.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="footnote">
                CareGap prototype · React + Spring Boot + PostgreSQL
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default App;
