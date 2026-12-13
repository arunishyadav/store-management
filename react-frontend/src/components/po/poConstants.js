export const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
];

export const UNIT_OPTIONS = [
  'Kg', 'Tons', 'Nos', 'Pcs', 'Bags', 'Mtr', 'Ft', 'Box', 'Ltr', 'Set', 'Roll'
];

export const PO_STATUS_STEPS = [
  { key: 'ORDER_PLACED', label: 'PO Created', hiLabel: 'PO Ban Gaya', color: '#64748b' },
  { key: 'NOT_DISPATCHED', label: 'Not Dispatched', hiLabel: 'Abhi Nikla Nahi', color: '#d97706' },
  { key: 'DISPATCHED', label: 'Dispatched', hiLabel: 'Material Nikal Gaya', color: '#0284c7' },
  { key: 'IN_TRANSIT', label: 'In Transit', hiLabel: 'Raste Mein Hai', color: '#2563eb' },
  { key: 'OUT_FOR_DELIVERY', label: 'Reaching Site', hiLabel: 'Site Ke Paas', color: '#7c3aed' },
  { key: 'RECEIVED', label: 'Received', hiLabel: 'Material Received ✅', color: '#16a34a' },
];

export const STATUS_META = {
  ORDER_PLACED: { label: 'PO Created', hiLabel: 'PO Ban Gaya', color: '#64748b', bg: '#f1f5f9', stepIndex: 0 },
  NOT_DISPATCHED: { label: 'Not Dispatched', hiLabel: 'Abhi Nikla Nahi', color: '#b45309', bg: '#fef3c7', stepIndex: 1 },
  DISPATCHED: { label: 'Dispatched', hiLabel: 'Material Nikal Gaya', color: '#0369a1', bg: '#e0f2fe', stepIndex: 2 },
  IN_TRANSIT: { label: 'In Transit', hiLabel: 'Raste Mein Hai', color: '#1d4ed8', bg: '#dbeafe', stepIndex: 3 },
  OUT_FOR_DELIVERY: { label: 'Reaching Site', hiLabel: 'Site Ke Paas Pahucha', color: '#6d28d9', bg: '#ede9fe', stepIndex: 4 },
  PARTIALLY_RECEIVED: { label: 'Partially Received', hiLabel: 'Kuch Material Aa Gaya', color: '#0f766e', bg: '#ccfbf1', stepIndex: 4 },
  RECEIVED: { label: 'Material Received', hiLabel: 'Material Received ✅', color: '#15803d', bg: '#dcfce7', stepIndex: 5 },
};

export function getStatusMeta(status) {
  const key = String(status || 'ORDER_PLACED').toUpperCase();
  return STATUS_META[key] || STATUS_META.ORDER_PLACED;
}

export function formatQty(val) {
  if (val === null || val === undefined || val === '') return '0';
  const num = Number(val);
  if (Number.isNaN(num)) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
}

export function formatDateTimeIST(dtStr) {
  if (!dtStr) return '-';
  try {
    // Backend sends LocalDateTime in IST without offset (e.g. 2026-12-13T15:50:00)
    const d = new Date(dtStr);
    if (Number.isNaN(d.getTime())) return String(dtStr);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return String(dtStr);
  }
}

export function formatDateOnly(dStr) {
  if (!dStr) return '-';
  try {
    const d = new Date(dStr);
    if (Number.isNaN(d.getTime())) return String(dStr);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(dStr);
  }
}

export function notifyPODataChanged() {
  window.dispatchEvent(new CustomEvent('po-data-changed'));
}
