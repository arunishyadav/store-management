import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Paper, Box, Typography, Chip, Button, Collapse, Grid, FormControl, InputLabel,
  Select, MenuItem, TextField, InputAdornment, LinearProgress, Divider
} from '@mui/material';
import {
  LocalShipping as ShippingIcon, Search as SearchIcon, ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon, LocationOn as LocationIcon, Schedule as ScheduleIcon,
  OpenInNew as OpenInNewIcon, CheckCircle as CheckCircleIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import useAuthStore from '../../store/authStore';
import { INDIAN_STATES, getStatusMeta, formatQty, formatDateTimeIST } from './poConstants';

export default function HomePOQuickTracker() {
  const user = useAuthStore(state => state.user);
  const selectedLocation = useAuthStore(state => state.selectedLocation);
  const navigate = useNavigate();

  const isAdmin = user?.role === 'SUPER_ADMIN';

  const [expanded, setExpanded] = useState(false);
  const [stateFilter, setStateFilter] = useState('ALL');
  const [siteFilter, setSiteFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [locations, setLocations] = useState([]);
  const [pos, setPos] = useState([]);
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    if (!user) return;
    if (isAdmin) {
      api.get('/api/v1/locations')
        .then(res => setLocations(res.data || []))
        .catch(() => {});
    }
  }, [user, isAdmin]);

  // Sync default state/site for non-admin or initial view
  useEffect(() => {
    if (!isAdmin && user) {
      setStateFilter(user.stateName || selectedLocation?.stateName || 'ALL');
      setSiteFilter(user.siteName || selectedLocation?.siteName || 'ALL');
    }
  }, [isAdmin, user, selectedLocation]);

  const fetchQuickData = useCallback(async () => {
    if (!user) return;
    try {
      const params = {};
      if (isAdmin) {
        if (stateFilter && stateFilter !== 'ALL') params.stateName = stateFilter;
        if (siteFilter && siteFilter !== 'ALL') params.siteName = siteFilter;
      }
      if (searchText.trim()) params.search = searchText.trim();

      const [poRes, sumRes] = await Promise.all([
        api.get('/api/v1/po', { params }),
        api.get('/api/v1/po/summary', { params }),
      ]);
      setPos(poRes.data || []);
      setSummary(sumRes.data || null);
    } catch {
      // Ignore quietly on home widget
    }
  }, [user, isAdmin, stateFilter, siteFilter, searchText]);

  useEffect(() => {
    fetchQuickData();
    const handleSync = () => fetchQuickData();
    window.addEventListener('po-data-changed', handleSync);
    return () => window.removeEventListener('po-data-changed', handleSync);
  }, [fetchQuickData]);

  // Available sites for selected State (combining locations + existing POs)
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

  const totalPOs = summary?.totalPOs ?? 0;
  const pendingPOs = summary?.pendingPOs ?? 0;
  const inTransitPOs = summary?.inTransitPOs ?? 0;
  const receivedPOs = summary?.receivedPOs ?? 0;

  // Don't clutter screen if there are literally 0 POs for a viewer/user unless expanded, still show compact bar so they know feature exists
  return (
    <Paper
      elevation={1}
      sx={{
        mb: 2,
        borderRadius: 2.5,
        border: '1px solid',
        borderColor: pendingPOs > 0 ? 'primary.main' : 'divider',
        overflow: 'hidden',
      }}
    >
      {/* Compact Header Strip */}
      <Box
        onClick={() => setExpanded(prev => !prev)}
        sx={{
          px: 2,
          py: 1.2,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          cursor: 'pointer',
          bgcolor: 'rgba(2, 132, 199, 0.06)',
          '&:hover': { bgcolor: 'rgba(2, 132, 199, 0.11)' },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <ShippingIcon color="primary" fontSize="small" />
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main">
            PO & Material Live Tracker
          </Typography>
          <Chip label={`Total: ${totalPOs}`} size="small" variant="outlined" sx={{ height: 22, fontWeight: 600 }} />
          {pendingPOs > 0 && (
            <Chip label={`Pending: ${pendingPOs}`} size="small" color="warning" sx={{ height: 22, fontWeight: 'bold' }} />
          )}
          {inTransitPOs > 0 && (
            <Chip label={`Raste Mein: ${inTransitPOs}`} size="small" color="info" sx={{ height: 22, fontWeight: 'bold' }} />
          )}
          <Chip label={`Received: ${receivedPOs}`} size="small" color="success" sx={{ height: 22, fontWeight: 'bold' }} />
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Button
            size="small"
            variant="outlined"
            endIcon={<OpenInNewIcon fontSize="small" />}
            onClick={(e) => { e.stopPropagation(); navigate('/po-tracker'); }}
            sx={{ textTransform: 'none', py: 0.3 }}
          >
            Full PO Tracker
          </Button>
          <Button
            size="small"
            variant="contained"
            endIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            onClick={(e) => { e.stopPropagation(); setExpanded(prev => !prev); }}
            sx={{ textTransform: 'none', py: 0.3 }}
          >
            {expanded ? 'Hide Search' : 'Track Material'}
          </Button>
        </Box>
      </Box>

      {/* Expandable Live Lookup Area */}
      <Collapse in={expanded}>
        <Divider />
        <Box sx={{ p: 2 }}>
          <Grid container spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
            {isAdmin ? (
              <>
                <Grid item xs={12} sm={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Select State</InputLabel>
                    <Select
                      label="Select State"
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
                    <InputLabel>Select Site Name</InputLabel>
                    <Select
                      label="Select Site Name"
                      value={siteFilter}
                      onChange={(e) => setSiteFilter(e.target.value)}
                    >
                      <MenuItem value="ALL">All Sites</MenuItem>
                      {availableSites.map(si => <MenuItem key={si} value={si}>{si}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>
              </>
            ) : (
              <Grid item xs={12} sm={4}>
                <Chip
                  icon={<LocationIcon />}
                  label={`Your Site: ${stateFilter} • ${siteFilter}`}
                  color="primary"
                  variant="outlined"
                  sx={{ fontWeight: 'bold', width: '100%', justifyContent: 'flex-start', py: 2.2 }}
                />
              </Grid>
            )}

            <Grid item xs={12} sm={isAdmin ? 6 : 8}>
              <TextField
                fullWidth
                size="small"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search PO Number, Vendor Name, ya Material details (e.g. 8mm TMT)..."
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  )
                }}
              />
            </Grid>
          </Grid>

          {/* Site/Material Quick Summary Counts */}
          {summary && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 2, p: 1.2, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Typography variant="body2">
                📦 Ordered Qty: <b>{formatQty(summary.totalOrderedQty)}</b>
              </Typography>
              <Typography variant="body2" color="success.main">
                ✅ Site Pe Aa Gaya (Received): <b>{formatQty(summary.totalReceivedQty)}</b>
              </Typography>
              <Typography variant="body2" color="warning.dark">
                ⏳ Pending Qty: <b>{formatQty(summary.totalPendingQty)}</b>
              </Typography>
            </Box>
          )}

          {/* Matching PO Cards Preview */}
          {pos.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
              Is filter ke liye koi PO nahi mila.
            </Typography>
          ) : (
            <Grid container spacing={1.5}>
              {pos.slice(0, 6).map(po => {
                const meta = getStatusMeta(po.status);
                const ord = po.totalOrderedQty || 0;
                const rec = po.totalReceivedQty || 0;
                const pend = po.totalPendingQty || 0;
                const pct = ord > 0 ? Math.min(100, Math.round((rec / ord) * 100)) : (po.status === 'RECEIVED' ? 100 : 0);

                return (
                  <Grid item xs={12} md={6} key={po.id}>
                    <Paper
                      variant="outlined"
                      onClick={() => navigate(`/po-tracker?poId=${po.id}`)}
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        cursor: 'pointer',
                        transition: '0.2s',
                        '&:hover': { borderColor: 'primary.main', boxShadow: 2 }
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.6 }}>
                        <Typography variant="subtitle2" fontWeight="bold" color="primary.main">
                          {po.poNumber} — {po.vendorName}
                        </Typography>
                        <Chip label={meta.hiLabel} size="small" sx={{ bgcolor: meta.bg, color: meta.color, fontWeight: 'bold', fontSize: '0.7rem' }} />
                      </Box>

                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.8 }}>
                        📍 {po.stateName} • <b>{po.siteName}</b>
                      </Typography>

                      {/* Material Details List */}
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6, mb: 1 }}>
                        {(po.items || []).map(it => (
                          <Chip
                            key={it.id}
                            size="small"
                            icon={it.received ? <CheckCircleIcon sx={{ fontSize: '0.9rem !important', color: '#16a34a !important' }} /> : undefined}
                            variant="outlined"
                            label={`${it.materialName}: Rec ${formatQty(it.receivedQuantity)}/${formatQty(it.orderedQuantity)} ${it.unit} (Pending: ${formatQty(it.pendingQuantity)})`}
                            sx={{ fontSize: '0.72rem' }}
                          />
                        ))}
                      </Box>

                      <LinearProgress
                        variant="determinate"
                        value={pct}
                        color={po.status === 'RECEIVED' ? 'success' : 'primary'}
                        sx={{ height: 6, borderRadius: 3, mb: 1 }}
                      />

                      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 1 }}>
                        <Typography variant="caption" fontWeight="bold" color="text.primary" sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
                          <LocationIcon sx={{ fontSize: 15, color: 'primary.main' }} />
                          Abhi Yahan: {po.currentLocation || 'Awaiting update'}
                        </Typography>
                        {po.status !== 'RECEIVED' && po.etaText && (
                          <Typography variant="caption" color="warning.dark" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center', gap: 0.4 }}>
                            <ScheduleIcon sx={{ fontSize: 15 }} />
                            ETA: {po.etaText}
                          </Typography>
                        )}
                      </Box>

                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.5 }}>
                        <Typography variant="caption" color="text.secondary">
                          Received: <b>{formatQty(rec)}</b> | Pending: <b>{formatQty(pend)}</b>
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          🕒 {formatDateTimeIST(po.lastTrackedAt || po.createdAt)}
                        </Typography>
                      </Box>
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          )}
        </Box>
      </Collapse>
    </Paper>
  );
}
