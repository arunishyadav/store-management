import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Box, Typography, Button, Paper, Grid, Card, CardContent, Chip, TextField,
  InputAdornment, FormControl, InputLabel, Select, MenuItem, CircularProgress,
  Stepper, Step, StepLabel, Checkbox, IconButton, Divider, Alert, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, LinearProgress, Tabs, Tab, Collapse
} from '@mui/material';
import {
  Add as AddIcon, Search as SearchIcon, LocalShipping as ShippingIcon,
  CheckCircle as CheckCircleIcon, PendingActions as PendingIcon,
  Description as FileIcon, Phone as PhoneIcon, LocationOn as LocationIcon,
  Schedule as ScheduleIcon, Edit as EditIcon, DeleteOutline as DeleteIcon,
  Timeline as TimelineIcon, Inventory2 as InventoryIcon, DoneAll as DoneAllIcon,
  NotificationsActive as NotifIcon, ExpandMore as ExpandMoreIcon, ExpandLess as ExpandLessIcon
} from '@mui/icons-material';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import useAuthStore from '../store/authStore';
import CreatePODialog from '../components/po/CreatePODialog';
import POAttachmentModal from '../components/po/POAttachmentModal';
import POTrackingModal from '../components/po/POTrackingModal';
import {
  INDIAN_STATES, PO_STATUS_STEPS, getStatusMeta, formatQty,
  formatDateTimeIST, formatDateOnly, notifyPODataChanged
} from '../components/po/poConstants';

export default function POTracker() {
  const user = useAuthStore(state => state.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const focusPoId = searchParams.get('poId');

  const isAdmin = user?.role === 'SUPER_ADMIN';
  const isIncharge = user?.role === 'STORE_INCHARGE';
  const canUpdateTracking = isAdmin || isIncharge;

  const [tab, setTab] = useState(0); // 0: All POs (Tracking), 1: Site-Wise & Material Counts
  const [pos, setPos] = useState([]);
  const [summary, setSummary] = useState(null);
  const [locations, setLocations] = useState([]);
  const [unreadNotifs, setUnreadNotifs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [stateFilter, setStateFilter] = useState('ALL');
  const [siteFilter, setSiteFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [editingPO, setEditingPO] = useState(null);
  const [attachmentPO, setAttachmentPO] = useState(null);
  const [trackingPO, setTrackingPO] = useState(null);
  const [partialDialog, setPartialDialog] = useState({ open: false, po: null, item: null, qty: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [expandedTimelineIds, setExpandedTimelineIds] = useState({});

  useEffect(() => {
    api.get('/api/v1/locations')
      .then(res => setLocations(res.data || []))
      .catch(() => {});
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (isAdmin) {
        if (stateFilter && stateFilter !== 'ALL') params.stateName = stateFilter;
        if (siteFilter && siteFilter !== 'ALL') params.siteName = siteFilter;
      }
      if (statusFilter && statusFilter !== 'ALL') params.status = statusFilter;
      if (searchText.trim()) params.search = searchText.trim();

      const sumParams = {};
      if (isAdmin) {
        if (stateFilter && stateFilter !== 'ALL') sumParams.stateName = stateFilter;
        if (siteFilter && siteFilter !== 'ALL') sumParams.siteName = siteFilter;
      }
      if (searchText.trim()) sumParams.search = searchText.trim();

      const [poRes, sumRes, notifRes] = await Promise.all([
        api.get('/api/v1/po', { params }),
        api.get('/api/v1/po/summary', { params: sumParams }),
        api.get('/api/v1/po/notifications'),
      ]);
      setPos(poRes.data || []);
      setSummary(sumRes.data || null);
      setUnreadNotifs((notifRes.data?.notifications || []).filter(n => n.unread));
    } catch (err) {
      setError(err.response?.data?.message || 'PO data load karne mein error aaya.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, stateFilter, siteFilter, statusFilter, searchText]);

  useEffect(() => {
    fetchAll();
    const handleSync = () => fetchAll();
    window.addEventListener('po-data-changed', handleSync);
    return () => window.removeEventListener('po-data-changed', handleSync);
  }, [fetchAll]);

  // If navigated via notification ?poId=..., open its tracking modal or expand it
  useEffect(() => {
    if (focusPoId && pos.length > 0) {
      const target = pos.find(p => String(p.id) === String(focusPoId));
      if (target) {
        setTrackingPO(target);
        setSearchParams({}, { replace: true });
      }
    }
  }, [focusPoId, pos, setSearchParams]);

  // Refresh open trackingPO reference whenever pos updates
  useEffect(() => {
    setTrackingPO(prev => {
      if (!prev) return null;
      return pos.find(p => p.id === prev.id) || prev;
    });
  }, [pos]);

  const availableSites = useMemo(() => {
    const set = new Set();
    locations.forEach(l => {
      const st = (l.stateName || l.name || '').trim();
      if (stateFilter === 'ALL' || st.toLowerCase() === stateFilter.toLowerCase()) {
        if (l.siteName) set.add(l.siteName.trim());
      }
    });
    pos.forEach(p => {
      if (stateFilter === 'ALL' || (p.stateName || '').toLowerCase() === stateFilter.toLowerCase()) {
        if (p.siteName) set.add(p.siteName.trim());
      }
    });
    return Array.from(set).sort();
  }, [locations, pos, stateFilter]);

  const handleToggleItemReceived = async (po, item) => {
    if (!canUpdateTracking) return;
    try {
      await api.post(`/api/v1/po/${po.id}/receive`, {
        itemId: item.id,
        received: !item.received,
      });
      notifyPODataChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Status update failed');
    }
  };

  const handleMarkAllReceived = async (po) => {
    if (!canUpdateTracking) return;
    try {
      await api.post(`/api/v1/po/${po.id}/receive`, {
        markAllReceived: true,
        remarks: `Full PO received at ${po.siteName}`,
      });
      notifyPODataChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Mark received failed');
    }
  };

  const handleSavePartialQty = async () => {
    const { po, item, qty } = partialDialog;
    if (!po || !item) return;
    try {
      await api.post(`/api/v1/po/${po.id}/receive`, {
        itemId: item.id,
        receivedQuantity: Number(qty) || 0,
      });
      setPartialDialog({ open: false, po: null, item: null, qty: '' });
      notifyPODataChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Quantity update failed');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/api/v1/po/${deleteTarget.id}`);
      setDeleteTarget(null);
      notifyPODataChanged();
    } catch (err) {
      setError(err.response?.data?.message || 'Delete failed');
    }
  };

  const handleDismissNotifications = async () => {
    try {
      await api.post('/api/v1/po/notifications/read-all');
      notifyPODataChanged();
    } catch {
      // ignore
    }
  };

  const ordQtyTotal = summary?.totalOrderedQty || 0;
  const recQtyTotal = summary?.totalReceivedQty || 0;
  const pendQtyTotal = summary?.totalPendingQty || 0;
  const overallPct = ordQtyTotal > 0 ? Math.min(100, Math.round((recQtyTotal / ordQtyTotal) * 100)) : 0;

  return (
    <Box>
      {/* Page Title & Create Button */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5, mb: 2.5 }}>
        <Box>
          <Typography variant="h5" fontWeight="bold" color="primary.main" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ShippingIcon /> PO & Material Live Tracker
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {isAdmin
              ? 'PO create karein, PDF/Image upload karein, aur har State & Site ka live tracking dekhein.'
              : isIncharge
              ? `Assigned Site: ${user?.stateName || ''} • ${user?.siteName || ''} — Vendor se baat karke material location aur received status update karein.`
              : `Site: ${user?.stateName || ''} • ${user?.siteName || ''} — View Only Mode`}
          </Typography>
        </Box>

        {isAdmin && (
          <Button
            variant="contained"
            size="medium"
            startIcon={<AddIcon />}
            onClick={() => { setEditingPO(null); setCreateOpen(true); }}
            sx={{ borderRadius: 2, fontWeight: 'bold', px: 2.5 }}
          >
            Create New PO
          </Button>
        )}
      </Box>

      {/* Unread Notification Alert Banner */}
      {unreadNotifs.length > 0 && (
        <Alert
          severity="info"
          icon={<NotifIcon />}
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            <Button color="inherit" size="small" onClick={handleDismissNotifications}>
              Mark Read
            </Button>
          }
        >
          <Typography variant="body2" fontWeight="bold">
            {unreadNotifs.length} New PO Notification{unreadNotifs.length > 1 ? 's' : ''}: {unreadNotifs[0].title}
          </Typography>
          <Typography variant="caption" display="block">
            {unreadNotifs[0].message}
          </Typography>
        </Alert>
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      {/* Top KPI Cards */}
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid item xs={6} sm={3}>
          <Card sx={{ borderRadius: 2.5, height: '100%' }}>
            <CardContent sx={{ p: { xs: 1.5, sm: 2 } }}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">TOTAL POs</Typography>
              <Typography variant="h4" fontWeight="bold" color="primary.main">{summary?.totalPOs ?? 0}</Typography>
              <Typography variant="caption" color="text.secondary">All assigned orders</Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={6} sm={3}>
          <Card sx={{ borderRadius: 2.5, height: '100%' }}>
            <CardContent sx={{ p: { xs: 1.5, sm: 2 } }}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">PENDING / TRANSIT</Typography>
              <Typography variant="h4" fontWeight="bold" color="warning.main">{summary?.pendingPOs ?? 0}</Typography>
              <Typography variant="caption" color="text.secondary">
                {summary?.inTransitPOs ?? 0} raste mein hain
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={6} sm={3}>
          <Card sx={{ borderRadius: 2.5, height: '100%' }}>
            <CardContent sx={{ p: { xs: 1.5, sm: 2 } }}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">RECEIVED POs ✅</Typography>
              <Typography variant="h4" fontWeight="bold" color="success.main">{summary?.receivedPOs ?? 0}</Typography>
              <Typography variant="caption" color="text.secondary">Delivered at site</Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={6} sm={3}>
          <Card sx={{ borderRadius: 2.5, height: '100%' }}>
            <CardContent sx={{ p: { xs: 1.5, sm: 2 } }}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">MATERIAL QTY COUNT</Typography>
              <Typography variant="body1" fontWeight="bold" color="success.main">
                Rec: {formatQty(recQtyTotal)} / {formatQty(ordQtyTotal)}
              </Typography>
              <Typography variant="body2" fontWeight="bold" color="warning.dark">
                Pending: {formatQty(pendQtyTotal)}
              </Typography>
              <LinearProgress variant="determinate" value={overallPct} color="success" sx={{ mt: 0.8, height: 6, borderRadius: 3 }} />
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Filters Panel */}
      <Paper sx={{ p: 2, mb: 2.5, borderRadius: 2.5 }}>
        <Grid container spacing={1.5} alignItems="center">
          {isAdmin && (
            <>
              <Grid item xs={12} sm={3}>
                <FormControl fullWidth size="small">
                  <InputLabel>Filter by State</InputLabel>
                  <Select
                    label="Filter by State"
                    value={stateFilter}
                    onChange={(e) => { setStateFilter(e.target.value); setSiteFilter('ALL'); }}
                  >
                    <MenuItem value="ALL">All States</MenuItem>
                    {INDIAN_STATES.map(st => <MenuItem key={st} value={st}>{st}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={3}>
                <FormControl fullWidth size="small">
                  <InputLabel>Filter by Site Name</InputLabel>
                  <Select
                    label="Filter by Site Name"
                    value={siteFilter}
                    onChange={(e) => setSiteFilter(e.target.value)}
                  >
                    <MenuItem value="ALL">All Sites</MenuItem>
                    {availableSites.map(si => <MenuItem key={si} value={si}>{si}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
            </>
          )}

          <Grid item xs={12} sm={isAdmin ? 6 : 12}>
            <TextField
              fullWidth
              size="small"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search PO Number, Vendor Name, Contact, Material Details, ya Current Location..."
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                )
              }}
            />
          </Grid>

          <Grid item xs={12}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.8 }}>
              {[
                { val: 'ALL', label: 'All POs' },
                { val: 'PENDING', label: 'Pending / Raste Mein' },
                { val: 'NOT_DISPATCHED', label: 'Abhi Nikla Nahi' },
                { val: 'IN_TRANSIT', label: 'In Transit' },
                { val: 'RECEIVED', label: 'Material Received ✅' },
              ].map(ch => (
                <Chip
                  key={ch.val}
                  label={ch.label}
                  clickable
                  color={statusFilter === ch.val ? 'primary' : 'default'}
                  variant={statusFilter === ch.val ? 'filled' : 'outlined'}
                  onClick={() => setStatusFilter(ch.val)}
                  size="small"
                />
              ))}
            </Box>
          </Grid>
        </Grid>
      </Paper>

      {/* Tabs: PO List vs Site-Wise Material Summary */}
      <Paper sx={{ mb: 2, borderRadius: 2 }}>
        <Tabs value={tab} onChange={(e, v) => setTab(v)} variant="fullWidth">
          <Tab icon={<ShippingIcon />} iconPosition="start" label={`PO Live Tracking (${pos.length})`} />
          <Tab icon={<InventoryIcon />} iconPosition="start" label={`Site-Wise & Material Counts (${summary?.siteSummaries?.length || 0} Sites)`} />
        </Tabs>
      </Paper>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
          <CircularProgress />
        </Box>
      ) : tab === 1 ? (
        /* TAB 2: Site-Wise & Material-Wise Received vs Pending Summary */
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {(!summary?.siteSummaries || summary.siteSummaries.length === 0) ? (
            <Paper sx={{ p: 4, textAlign: 'center', borderRadius: 2.5 }}>
              <Typography color="text.secondary">Abhi koi site summary data nahi hai.</Typography>
            </Paper>
          ) : (
            summary.siteSummaries.map((site, idx) => (
              <Paper key={idx} sx={{ p: 2, borderRadius: 2.5 }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
                  <Box>
                    <Typography variant="subtitle1" fontWeight="bold" color="primary.main">
                      🏢 {site.siteName} ({site.stateName})
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      POs: {site.totalPOs} Total | {site.receivedPOs} Received | {site.pendingPOs} Pending
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Chip label={`Ordered: ${formatQty(site.totalOrderedQty)}`} size="small" variant="outlined" />
                    <Chip label={`Received: ${formatQty(site.totalReceivedQty)}`} size="small" color="success" />
                    <Chip label={`Pending: ${formatQty(site.totalPendingQty)}`} size="small" color={site.totalPendingQty > 0 ? 'warning' : 'default'} />
                  </Box>
                </Box>

                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell><b>Material</b></TableCell>
                        <TableCell align="right"><b>Ordered</b></TableCell>
                        <TableCell align="right"><b>Received ✅</b></TableCell>
                        <TableCell align="right"><b>Pending ⏳</b></TableCell>
                        <TableCell><b>Current Status & Location</b></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {site.materials.map((m, mIdx) => {
                        const meta = getStatusMeta(m.latestStatus);
                        return (
                          <TableRow key={mIdx}>
                            <TableCell>
                              <Typography variant="body2" fontWeight="bold">{m.materialName}</Typography>
                              {m.lastPoNumber && <Typography variant="caption" color="text.secondary">Ref: {m.lastPoNumber}</Typography>}
                            </TableCell>
                            <TableCell align="right">{formatQty(m.orderedQty)} {m.unit}</TableCell>
                            <TableCell align="right" sx={{ color: 'success.main', fontWeight: 'bold' }}>
                              {formatQty(m.receivedQty)} {m.unit}
                            </TableCell>
                            <TableCell align="right" sx={{ color: m.pendingQty > 0 ? 'warning.dark' : 'text.secondary', fontWeight: 'bold' }}>
                              {formatQty(m.pendingQty)} {m.unit}
                            </TableCell>
                            <TableCell>
                              <Chip label={meta.hiLabel} size="small" sx={{ bgcolor: meta.bg, color: meta.color, fontWeight: 'bold', mr: 0.8, mb: 0.3 }} />
                              {m.pendingQty > 0 && m.currentLocation && (
                                <Typography variant="caption" display="block" color="text.secondary">
                                  📍 {m.currentLocation} {m.etaText ? `• ETA: ${m.etaText}` : ''}
                                </Typography>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>
            ))
          )}
        </Box>
      ) : (
        /* TAB 1: Amazon / Flipkart Style PO Cards */
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {pos.length === 0 ? (
            <Paper sx={{ p: 5, textAlign: 'center', borderRadius: 3 }}>
              <ShippingIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
              <Typography variant="h6" color="text.secondary">Koi Purchase Order nahi mila</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {isAdmin ? 'Upar "Create New PO" button dabakar pehla PO upload karein.' : 'Aapki site ke liye abhi koi PO assign nahi hua hai.'}
              </Typography>
            </Paper>
          ) : (
            pos.map((po) => {
              const meta = getStatusMeta(po.status);
              const isTimelineOpen = Boolean(expandedTimelineIds[po.id]);
              const isAllReceived = po.status === 'RECEIVED';

              return (
                <Paper
                  key={po.id}
                  elevation={2}
                  sx={{
                    p: { xs: 1.5, sm: 2.5 },
                    borderRadius: 3,
                    border: '1px solid',
                    borderColor: isAllReceived ? 'success.light' : 'divider',
                  }}
                >
                  {/* Card Top Row */}
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, mb: 1.5 }}>
                    <Box>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                        <Typography variant="h6" fontWeight="bold" color="primary.main">
                          {po.poNumber}
                        </Typography>
                        <Chip
                          label={meta.hiLabel}
                          size="small"
                          sx={{ bgcolor: meta.bg, color: meta.color, fontWeight: 'bold' }}
                        />
                        <Chip
                          icon={<LocationIcon sx={{ fontSize: '0.95rem !important' }} />}
                          label={`${po.stateName} • ${po.siteName}`}
                          size="small"
                          variant="outlined"
                          color="primary"
                          sx={{ fontWeight: 'bold' }}
                        />
                      </Box>

                      <Typography variant="body2" sx={{ mt: 0.8 }}>
                        <b>Vendor:</b> {po.vendorName}
                        {po.vendorContact && (
                          <>
                            {' • '}
                            <Button
                              component="a"
                              href={`tel:${po.vendorContact}`}
                              size="small"
                              startIcon={<PhoneIcon fontSize="small" />}
                              sx={{ textTransform: 'none', py: 0, minHeight: 0, fontWeight: 'bold' }}
                            >
                              {po.vendorContact}
                            </Button>
                          </>
                        )}
                      </Typography>

                      <Typography variant="caption" color="text.secondary" display="block">
                        PO Date: {formatDateOnly(po.poDate)} | Created: {formatDateTimeIST(po.createdAt)}
                        {po.generalRemarks ? ` | Note: ${po.generalRemarks}` : ''}
                      </Typography>
                    </Box>

                    {/* Top Right Quick Actions */}
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                      {po.attachmentId && (
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<FileIcon />}
                          onClick={() => setAttachmentPO(po)}
                        >
                          View PO {po.attachmentFileName?.toLowerCase().endsWith('.pdf') ? 'PDF' : 'File'}
                        </Button>
                      )}
                      {isAdmin && (
                        <>
                          <Tooltip title="Edit PO">
                            <IconButton size="small" color="primary" onClick={() => { setEditingPO(po); setCreateOpen(true); }}>
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete PO">
                            <IconButton size="small" color="error" onClick={() => setDeleteTarget(po)}>
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                    </Box>
                  </Box>

                  {/* Amazon / Flipkart Style Progress Stepper */}
                  <Box sx={{ my: 2, p: 1.5, borderRadius: 2, bgcolor: 'action.hover', overflowX: 'auto' }}>
                    <Stepper activeStep={meta.stepIndex} alternativeLabel sx={{ minWidth: 520 }}>
                      {PO_STATUS_STEPS.map((step, sIdx) => (
                        <Step key={step.key} completed={meta.stepIndex > sIdx || isAllReceived}>
                          <StepLabel>
                            <Typography variant="caption" fontWeight="bold" display="block">{step.label}</Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.66rem' }}>{step.hiLabel}</Typography>
                          </StepLabel>
                        </Step>
                      ))}
                    </Stepper>
                  </Box>

                  {/* Live Current Location & ETA Box */}
                  <Paper
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      mb: 2,
                      borderRadius: 2,
                      bgcolor: isAllReceived ? 'rgba(22, 163, 74, 0.06)' : 'rgba(2, 132, 199, 0.05)',
                      borderColor: isAllReceived ? 'success.main' : 'info.light',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1.5,
                    }}
                  >
                    <Box>
                      <Typography variant="body2" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                        <LocationIcon fontSize="small" color={isAllReceived ? 'success' : 'primary'} />
                        Abhi Material Kahan Pahucha: {po.currentLocation || 'Awaiting update'}
                      </Typography>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 0.5 }}>
                        <Typography variant="caption" fontWeight="bold" color={isAllReceived ? 'success.main' : 'warning.dark'} sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
                          <ScheduleIcon sx={{ fontSize: 15 }} />
                          ETA / Time Remaining: {po.etaText || '-'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          🕒 Last Update: {formatDateTimeIST(po.lastTrackedAt || po.createdAt)} {po.lastTrackedBy ? `by ${po.lastTrackedBy}` : ''}
                        </Typography>
                      </Box>
                      {po.lastTrackingRemarks && (
                        <Typography variant="caption" color="text.primary" display="block" sx={{ mt: 0.5 }}>
                          💬 {po.lastTrackingRemarks}
                        </Typography>
                      )}
                    </Box>

                    {canUpdateTracking && (
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        <Button
                          variant="contained"
                          size="small"
                          startIcon={<ShippingIcon />}
                          onClick={() => setTrackingPO(po)}
                        >
                          Update Location / ETA
                        </Button>
                        {!isAllReceived && (
                          <Button
                            variant="contained"
                            color="success"
                            size="small"
                            startIcon={<DoneAllIcon />}
                            onClick={() => handleMarkAllReceived(po)}
                          >
                            Tick All Received ✅
                          </Button>
                        )}
                      </Box>
                    )}
                  </Paper>

                  {/* Materials Checklist inside PO */}
                  <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                    🧱 Materials in this PO (Ordered: {formatQty(po.totalOrderedQty)} | Received: {formatQty(po.totalReceivedQty)} | Pending: {formatQty(po.totalPendingQty)})
                  </Typography>

                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {(po.items || []).map(item => (
                      <Paper
                        key={item.id}
                        variant="outlined"
                        sx={{
                          px: 1.5,
                          py: 1,
                          borderRadius: 2,
                          display: 'flex',
                          flexWrap: 'wrap',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 1,
                          bgcolor: item.received ? 'rgba(22, 163, 74, 0.05)' : 'transparent',
                        }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          {canUpdateTracking ? (
                            <Tooltip title={item.received ? 'Mark Pending' : 'Tick Material Received'}>
                              <Checkbox
                                checked={Boolean(item.received)}
                                color="success"
                                onChange={() => handleToggleItemReceived(po, item)}
                                sx={{ p: 0.5 }}
                              />
                            </Tooltip>
                          ) : (
                            item.received
                              ? <CheckCircleIcon color="success" fontSize="small" />
                              : <PendingIcon color="warning" fontSize="small" />
                          )}
                          <Box>
                            <Typography variant="body2" fontWeight="bold" sx={{ textDecoration: item.received ? 'none' : 'none' }}>
                              {item.materialName}
                            </Typography>
                            {item.materialDetails && (
                              <Typography variant="caption" color="text.secondary" display="block">
                                {item.materialDetails}
                              </Typography>
                            )}
                          </Box>
                        </Box>

                        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                          <Chip label={`Ordered: ${formatQty(item.orderedQuantity)} ${item.unit}`} size="small" variant="outlined" />
                          <Chip
                            label={`Rec: ${formatQty(item.receivedQuantity)} ${item.unit}`}
                            size="small"
                            color={item.receivedQuantity > 0 ? 'success' : 'default'}
                            variant={item.received ? 'filled' : 'outlined'}
                          />
                          <Chip
                            label={`Pending: ${formatQty(item.pendingQuantity)} ${item.unit}`}
                            size="small"
                            color={item.pendingQuantity > 0 ? 'warning' : 'default'}
                          />
                          {canUpdateTracking && (
                            <Button
                              size="small"
                              variant="text"
                              onClick={() => setPartialDialog({ open: true, po, item, qty: String(item.receivedQuantity ?? 0) })}
                              sx={{ textTransform: 'none', minWidth: 'auto', fontSize: '0.75rem' }}
                            >
                              Edit Qty
                            </Button>
                          )}
                        </Box>
                      </Paper>
                    ))}
                  </Box>

                  {/* Bottom Timeline Toggle */}
                  <Box sx={{ mt: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Button
                      size="small"
                      startIcon={<TimelineIcon />}
                      endIcon={isTimelineOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                      onClick={() => setExpandedTimelineIds(prev => ({ ...prev, [po.id]: !prev[po.id] }))}
                    >
                      Tracking History ({po.trackingUpdates?.length || 0} Updates)
                    </Button>
                    <Button size="small" onClick={() => setTrackingPO(po)}>
                      Open Full Tracking →
                    </Button>
                  </Box>

                  <Collapse in={isTimelineOpen}>
                    <Divider sx={{ my: 1.5 }} />
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, pl: 1.5, borderLeft: '2px solid', borderColor: 'primary.main' }}>
                      {(po.trackingUpdates || []).map((u, uIdx) => (
                        <Box key={u.id || uIdx} sx={{ pb: 0.5 }}>
                          <Typography variant="caption" fontWeight="bold" color="primary.main">
                            🕒 {formatDateTimeIST(u.updatedAt)} — {getStatusMeta(u.status).hiLabel}
                          </Typography>
                          <Typography variant="caption" display="block">
                            📍 {u.locationReached || '-'} {u.etaText ? `| ⏳ ETA: ${u.etaText}` : ''}
                          </Typography>
                          {u.remarks && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              💬 {u.remarks} ({u.updatedByName})
                            </Typography>
                          )}
                        </Box>
                      ))}
                    </Box>
                  </Collapse>
                </Paper>
              );
            })
          )}
        </Box>
      )}

      {/* Create / Edit PO Modal */}
      <CreatePODialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        locations={locations}
        editingPO={editingPO}
      />

      {/* View / Download PO PDF or Image Modal */}
      <POAttachmentModal
        open={Boolean(attachmentPO)}
        onClose={() => setAttachmentPO(null)}
        po={attachmentPO}
      />

      {/* Full Live Tracking & Update Modal */}
      <POTrackingModal
        open={Boolean(trackingPO)}
        onClose={() => setTrackingPO(null)}
        po={trackingPO}
        canEdit={canUpdateTracking}
        onUpdated={(updated) => setTrackingPO(updated)}
      />

      {/* Partial Quantity Dialog */}
      <Dialog open={partialDialog.open} onClose={() => setPartialDialog({ open: false, po: null, item: null, qty: '' })} maxWidth="xs" fullWidth>
        <DialogTitle>Update Received Quantity</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            <b>{partialDialog.item?.materialName}</b> (Ordered: {formatQty(partialDialog.item?.orderedQuantity)} {partialDialog.item?.unit})
          </Typography>
          <TextField
            label={`Received Quantity (${partialDialog.item?.unit || ''})`}
            type="number"
            inputProps={{ min: 0, max: partialDialog.item?.orderedQuantity || undefined, step: 'any' }}
            value={partialDialog.qty}
            onChange={(e) => setPartialDialog(prev => ({ ...prev, qty: e.target.value }))}
            fullWidth
            autoFocus
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPartialDialog({ open: false, po: null, item: null, qty: '' })}>Cancel</Button>
          <Button variant="contained" color="success" onClick={handleSavePartialQty}>Save</Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete PO?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Kya aap sach mein PO <b>{deleteTarget?.poNumber}</b> ({deleteTarget?.siteName}) ko delete karna chahte hain?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={handleConfirmDelete}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
