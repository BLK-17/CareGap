import { useCallback, useEffect, useMemo, useState } from 'react';
import './App.css';
import Login from './Login.jsx';

const API_URL = '/api/tasks';
const STAFF_API_URL = '/api/admin/staff';
const DOCTORS_API_URL = '/api/staff/doctors';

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
  assignedDoctorId: '',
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

// Crisp Lucide-style SVG Icons
const IconDashboard = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="7" height="9" x="3" y="3" rx="1" />
    <rect width="7" height="5" x="14" y="3" rx="1" />
    <rect width="7" height="9" x="14" y="12" rx="1" />
    <rect width="7" height="5" x="3" y="16" rx="1" />
  </svg>
);

const IconTasks = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m9 11 3 3L22 4" />
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </svg>
);

const IconReferrals = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

const IconStaff = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const IconRefresh = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
    <path d="M16 21h5v-5" />
  </svg>
);

const IconPlus = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const IconLogout = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

function App() {
  // Authentication
  const [staff, setStaff] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Task data and request states
  const [tasks, setTasks] = useState([]);
  const [doctors, setDoctors] = useState([]);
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

  // Helper to extract clean error message
  async function parseErrorMessage(response, defaultMsg) {
    try {
      const text = await response.text();
      try {
        const json = JSON.parse(text);
        if (json.error) return json.error;
        if (json.message) return json.message;
      } catch {
        if (text && text.length < 150 && !text.includes('<')) {
          return text;
        }
      }
    } catch {
      // ignore
    }
    return defaultMsg;
  }

  // Load tasks from the authenticated API.
  const loadTasks = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoading(true);
    }
    setError('');

    try {
      const response = await fetch(API_URL, {
        credentials: 'include',
      });

      if (!response.ok) {
        const msg = await parseErrorMessage(response, `Failed to load tasks (${response.status})`);
        throw new Error(msg);
      }

      const data = await response.json();
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.');
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }, []);

  // Load active doctors for task assignment.
  const loadDoctors = useCallback(async () => {
    try {
      const response = await fetch(DOCTORS_API_URL, {
        credentials: 'include',
      });

      if (!response.ok) {
        return;
      }

      const data = await response.json();
      setDoctors(Array.isArray(data) ? data : []);
    } catch {
      // Ignore transient errors so task operations stay unaffected
    }
  }, []);

  // Load staff records (Admin only).
  const loadStaffMembers = useCallback(async () => {
    setStaffLoading(true);
    setError('');

    try {
      const response = await fetch(STAFF_API_URL, {
        credentials: 'include',
      });

      if (!response.ok) {
        const msg = await parseErrorMessage(response, `Failed to load staff list (${response.status})`);
        throw new Error(msg);
      }

      const data = await response.json();
      setStaffMembers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Unable to load staff members.');
    } finally {
      setStaffLoading(false);
    }
  }, []);

  // Check current session on mount.
  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch('/api/auth/me', {
          credentials: 'include',
        });

        if (response.ok) {
          const data = await response.json();
          if (data && data.staff) {
            setStaff(data.staff);
          }
        }
      } catch {
        // Not logged in or network error.
      } finally {
        setAuthChecking(false);
      }
    }

    checkSession();
  }, []);

  // Load tasks and doctors after authentication.
  useEffect(() => {
    if (staff) {
      if (staff.role === 'REFERRAL_STAFF' && activePage === 'tasks') {
        setActivePage('dashboard');
      }
      loadTasks();
      loadDoctors();
    } else if (!authChecking) {
      setTasks([]);
      setDoctors([]);
      setLoading(false);
    }
  }, [staff, authChecking, loadTasks, loadDoctors, activePage]);

  // Load staff records when an administrator opens staff management.
  useEffect(() => {
    if (staff?.role === 'ADMIN' && activePage === 'staff') {
      loadStaffMembers();
    }
  }, [staff, activePage, loadStaffMembers]);

  async function handleLogin(email, password) {
    setLoginLoading(true);
    setLoginError('');

    try {
      const csrfResponse = await fetch('/api/auth/csrf', {
        credentials: 'include',
      });

      if (!csrfResponse.ok) {
        throw new Error(
          `Unable to obtain security token (${csrfResponse.status})`
        );
      }

      const csrfData = await csrfResponse.json();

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

    const relevantTasks = staff?.role === 'REFERRAL_STAFF'
      ? activeTasks.filter(t => t.referralRequired)
      : activeTasks;

    return {
      Pending: relevantTasks.filter(
        (task) => task.status === 'PENDING'
      ).length,

      'In Progress': relevantTasks.filter(
        (task) => task.status === 'IN_PROGRESS'
      ).length,

      Completed: relevantTasks.filter(
        (task) => task.status === 'COMPLETED'
      ).length,

      Overdue: relevantTasks.filter(
        (task) =>
          task.status !== 'COMPLETED' &&
          task.dueDate &&
          task.dueDate < today
      ).length,
    };
  }, [tasks, today, staff]);

  // Search and filters for tasks.
  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();

    return tasks.filter((task) => {
      if (staff?.role === 'REFERRAL_STAFF' && !task.referralRequired) {
        return false;
      }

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
    staff,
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

      if (!response.ok) {
        const msg = await parseErrorMessage(response, 'Staff account registration failed.');
        throw new Error(msg);
      }

      const data = await response.json().catch(() => ({}));

      setStaffForm({ ...EMPTY_STAFF_FORM });
      setNotice(
        data.message || 'Staff account created successfully.'
      );

      await loadStaffMembers();
      await loadDoctors();
    } catch (err) {
      setError(err.message || 'Unable to create staff account.');
    } finally {
      setStaffSaving(false);
    }
  }

  function navigateTo(page) {
    if (staff?.role === 'REFERRAL_STAFF' && page === 'tasks') {
      return;
    }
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
    loadDoctors();
    setError('');
    setNotice('');
    setFormOpen(true);
  }

  function openEditForm(task) {
    if (staff?.role === 'REFERRAL_STAFF' && !task.referralRequired) {
      setError('Referral staff can only update tasks where referral is required.');
      return;
    }

    setEditingId(task.id);

    setForm({
      patientReference: task.patientReference || '',
      taskTitle: task.taskTitle || '',
      description: task.description || '',
      priority: task.priority || 'MEDIUM',
      status: task.status || 'PENDING',
      dueDate: task.dueDate || '',
      referralRequired: Boolean(task.referralRequired),
      assignedDoctorId:
        task.assignedDoctorId !== null && task.assignedDoctorId !== undefined
          ? String(task.assignedDoctorId)
          : '',
    });

    loadDoctors();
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

    const assignedDoctorId =
      form.assignedDoctorId === '' ? null : Number(form.assignedDoctorId);

    const payload = editingId !== null && staff?.role === 'SCHEDULER'
      ? {
          status: form.status,
          dueDate: form.dueDate || null,
          description: form.description.trim(),
        }
      : {
          ...form,
          patientReference: form.patientReference.trim(),
          taskTitle: form.taskTitle.trim(),
          description: form.description.trim(),
          dueDate: form.dueDate || null,
          assignedDoctorId,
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
        const msg = await parseErrorMessage(response, 'Failed to save task updates.');
        throw new Error(msg);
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
        const msg = await parseErrorMessage(response, 'Failed to delete task.');
        throw new Error(msg);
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

      if (!response.ok) {
        const msg = await parseErrorMessage(response, 'Failed to remove staff account.');
        throw new Error(msg);
      }

      const data = await response.json().catch(() => ({}));
      setNotice(data.message || 'Staff account removed successfully.');
      await loadStaffMembers();
      await loadDoctors();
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
        setError('Logout failed. Please try again.');
        return;
      }

      setStaff(null);
      setTasks([]);
      setDoctors([]);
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
  const isScheduler = staff.role === 'SCHEDULER';
  const isReferralStaff = staff.role === 'REFERRAL_STAFF';
  const canAddTask = ['ADMIN', 'DOCTOR', 'COORDINATOR'].includes(staff.role);
  const canDeleteTask = isAdmin;

  const doctorNameById = new Map(
    doctors.map((doc) => [String(doc.id), doc.fullName])
  );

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
        <div className="sidebar-brand">
          <span className="brand-badge" aria-hidden="true">✦</span>
          <h2>CareGap</h2>
        </div>
        <p className="sidebar-subtitle">CARE COORDINATION</p>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <button
            type="button"
            className={`nav-link ${activePage === 'dashboard' ? 'active' : ''}`}
            onClick={() => navigateTo('dashboard')}
          >
            <IconDashboard /> Dashboard
          </button>

          {!isReferralStaff && (
            <button
              type="button"
              className={`nav-link ${activePage === 'tasks' ? 'active' : ''}`}
              onClick={() => navigateTo('tasks')}
            >
              <IconTasks /> Follow-up Tasks
            </button>
          )}

          <button
            type="button"
            className={`nav-link ${activePage === 'referrals' ? 'active' : ''}`}
            onClick={() => navigateTo('referrals')}
          >
            <IconReferrals /> Referrals
          </button>

          {isAdmin && (
            <button
              type="button"
              className={`nav-link ${activePage === 'staff' ? 'active' : ''}`}
              onClick={() => navigateTo('staff')}
            >
              <IconStaff /> Staff Management
            </button>
          )}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-user-card">
            <div className="user-avatar">
              {(staff.fullName || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="user-info">
              <strong>{staff.fullName}</strong>
              <span className="user-role-badge">{formatStatus(staff.role)}</span>
            </div>
          </div>

          <button
            type="button"
            className="logout-btn"
            onClick={handleLogout}
          >
            <IconLogout /> Sign out
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">CLINICAL PLATFORM</p>
            <h1>{pageTitle}</h1>
            <p className="muted">{pageDescription}</p>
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
                  if (!isReferralStaff) {
                    setActivePage('tasks');
                    setCardFilter(stat.filter);
                    setStatusFilter('ALL');
                    setPriorityFilter('ALL');
                  }
                }}
              >
                <div className="stat-card-header">
                  <span className={`dot ${stat.color}`} />
                  <p className="muted">{stat.label} tasks</p>
                </div>
                <h2>{counts[stat.label]}</h2>
                {!isReferralStaff && <span className="stat-hint">View tasks →</span>}
              </button>
            ))}
          </section>
        )}

        {error && (
          <div className="alert error-alert" role="alert">
            <strong>Action failed:</strong> {error}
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
                  Register a team member in the secure CareGap system.
                </p>
              </div>

              <button
                type="button"
                className="secondary-btn"
                onClick={loadStaffMembers}
                disabled={staffLoading}
              >
                <IconRefresh /> {staffLoading ? 'Refreshing…' : 'Refresh staff'}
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

            <div className="panel-heading" style={{ marginTop: '2.5rem' }}>
              <div>
                <h2>Registered stakeholders</h2>
                <p className="muted">
                  Active staff members authorized in the system.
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
                        <td colSpan={4} className="empty-state">
                          No staff accounts loaded. Use Refresh staff to retry.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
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
                      {isScheduler ? 'Update scheduling details for this task.' : 'Manage clinical task information.'}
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
                      {isScheduler ? (
                        <div className="readonly-field-text">{form.patientReference || '—'}</div>
                      ) : (
                        <input
                          name="patientReference"
                          value={form.patientReference}
                          onChange={handleChange}
                          placeholder="e.g. DEMO-003"
                          maxLength={50}
                          required
                        />
                      )}
                    </label>

                    <label>
                      Task title *
                      {isScheduler ? (
                        <div className="readonly-field-text">{form.taskTitle || '—'}</div>
                      ) : (
                        <input
                          name="taskTitle"
                          value={form.taskTitle}
                          onChange={handleChange}
                          placeholder="e.g. Schedule follow-up"
                          maxLength={200}
                          required
                        />
                      )}
                    </label>

                    <label>
                      Assigned doctor
                      {isScheduler ? (
                        <div className="readonly-field-text">
                          {doctorNameById.get(String(form.assignedDoctorId)) || 'Unassigned'}
                        </div>
                      ) : (
                        <select
                          name="assignedDoctorId"
                          value={form.assignedDoctorId}
                          onChange={handleChange}
                        >
                          <option value="">Unassigned</option>
                          {doctors.map((doc) => (
                            <option key={doc.id} value={String(doc.id)}>
                              {doc.fullName}
                            </option>
                          ))}
                        </select>
                      )}
                    </label>

                    <label className="full-width">
                      Description / Notes
                      <textarea
                        name="description"
                        value={form.description}
                        onChange={handleChange}
                        placeholder="Add clinical task notes…"
                        rows={3}
                      />
                    </label>

                    {!isScheduler && (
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
                    )}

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

                    {!isScheduler && (
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          name="referralRequired"
                          checked={form.referralRequired}
                          onChange={handleChange}
                        />
                        Referral required
                      </label>
                    )}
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
                      ? 'Referral queue'
                      : activePage === 'tasks'
                        ? 'All follow-up tasks'
                        : 'Recent follow-up tasks'}
                  </h2>
                  <p className="muted">
                    {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'} shown
                  </p>
                </div>

                <div className="toolbar-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => loadTasks(true)}
                    disabled={loading}
                  >
                    <IconRefresh /> {loading ? 'Refreshing…' : 'Refresh'}
                  </button>

                  {canAddTask && activePage !== 'referrals' && (
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={openCreateForm}
                    >
                      <IconPlus /> Add task
                    </button>
                  )}
                </div>
              </div>

              <div className="filters">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by patient ID, task title, or notes…"
                  aria-label="Search tasks"
                />

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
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
                  onChange={(e) => setPriorityFilter(e.target.value)}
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

              {loading ? (
                <p className="empty-state">Loading follow-up tasks…</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Patient</th>
                        <th>Task</th>
                        <th>Doctor</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Due date</th>
                        <th>Referral</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTasks.map((task) => {
                        const canEditTask = !isReferralStaff || task.referralRequired;
                        const assignedDoctorName =
                          task.assignedDoctorId !== null && task.assignedDoctorId !== undefined
                            ? doctorNameById.get(String(task.assignedDoctorId)) || `Doctor #${task.assignedDoctorId}`
                            : '—';

                        return (
                          <tr key={task.id}>
                            <td><strong>{task.patientReference}</strong></td>
                            <td>
                              <div className="task-title-cell">
                                <strong>{task.taskTitle}</strong>
                                {task.description && (
                                  <span className="muted task-subtext">{task.description}</span>
                                )}
                              </div>
                            </td>
                            <td>{assignedDoctorName}</td>
                            <td>
                              <span className={`priority ${(task.priority || 'MEDIUM').toLowerCase()}`}>
                                {task.priority || 'MEDIUM'}
                              </span>
                            </td>
                            <td>
                              <span className={`status ${(task.status || 'PENDING').toLowerCase().replaceAll('_', '-')}`}>
                                {formatStatus(task.status)}
                              </span>
                            </td>
                            <td>{formatDate(task.dueDate)}</td>
                            <td>
                              {task.referralRequired ? 'Required' : 'No'}
                            </td>
                            <td className="actions-cell">
                              {canEditTask && (
                                <button
                                  type="button"
                                  className="small-btn"
                                  onClick={() => openEditForm(task)}
                                >
                                  Edit
                                </button>
                              )}

                              {canDeleteTask && (
                                <button
                                  type="button"
                                  className="small-btn danger-btn"
                                  onClick={() => handleDeleteTask(task)}
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}

                      {filteredTasks.length === 0 && (
                        <tr>
                          <td colSpan={8} className="empty-state">
                            No follow-up tasks match the current filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default App;