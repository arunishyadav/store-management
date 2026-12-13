import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, Typography,
  TextField, Chip, Divider, Paper, Alert, IconButton, CircularProgress,
  Stepper, Step, StepLabel
} from '@mui/material';
import {
  Close as CloseIcon, Phone as PhoneIcon, LocationOn as LocationIcon,
  Schedule as ScheduleIcon, CheckCircle as CheckCircleIcon, LocalShipping as ShippingIcon
} from '@mui/icons-material';
import api from '../../services/api';
import { PO_STATUS_STEPS, getStatusMeta, formatDateTimeIST, notifyPODataChanged } from './poConstants';

const QUICK_STATUS_CHOICES = [
  { key: 'NOT_DISPATCHED', label: 'Abhi Nikla Nahi (Not Dispatched)' },
  { key: 'DISPATCHED', label: 'Material Nikal Gaya (Dispatched)' },
  { key: 'IN_TRANSIT', label: 'Raste Mein Hai (In Transit)' },
  { key: 'OUT_FOR_DELIVERY', label: 'Site Ke Paas Pahucha' },
  { key: 'PARTIALLY_RECEIVED', label: 'Partially Received' },
  { key: 'RECEIVED', label: 'Material Received ✅' },
];

const QUICK_ETA_CHIPS = [
  '2-4 Hours',
  'Today Evening',
  'Tomorrow Morning',
  'Approx 1 Day',
  'Approx 2 Days',
  'Approx 3-5 Days',
];

export default function POTrackingModal({ open, onClose, po, canEdit = false, onUpdated }) {
  const [status, setStatus] = useState('IN_TRANSIT');
  const [locationReached, setLocationReached] = useState('');
  const [etaText, setEtaText] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && po) {
      setError('');
      setStatus(po.status && po.status !== 'ORDER_PLACED' ? po.status : 'NOT_DISPATCHED');
      setLocationReached(po.currentLocation || '');
      setEtaText(po.etaText || '');
      setRemarks('');
    }
  }, [open, po]);

  if (!po) return null;

  const currentMeta = getStatusMeta(po.status);

  const handleSaveTracking = async () => {
    setError('');
    if (!locationReached.trim() && status !== 'RECEIVED') {
      setError('Please enter where the material has reached (e.g. Jaipur Highway / Vendor Godown).');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post(`/api/v1/po/${po.id}/tracking`, {
        status,
        locationReached: locationReached.trim() || (status === 'RECEIVED' ? `Received at ${po.siteName}` : ''),
        etaText: etaText.trim() || (status === 'RECEIVED' ? 'Delivered at Site' : ''),
        remarks: remarks.trim(),
      });
      notifyPODataChanged();
      if (onUpdated) onUpdated(res.data);
      setRemarks('');
    } catch (err) {
      setError(err.response?.data?.message || 'Tracking update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
        <Box>
          <Typography variant="h6" fontWeight="bold">
            🚚 Live Tracking — {po.poNumber}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {po.stateName} • {po.siteName} | Vendor: <b>{po.vendorName}</b>
          </Typography>
        </Box>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <Divider />

      <DialogContent sx={{ pt: 2 }}>
        {/* Vendor Call Box */}
        <Paper variant="outlined" sx={{ p: 1.5, mb: 2, borderRadius: 2, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, bgcolor: 'action.hover' }}>
          <Box>
            <Typography variant="body2" fontWeight="bold">
              Vendor: {po.vendorName}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Contact: {po.vendorContact || 'Not provided'}
            </Typography>
          </Box>
          {po.vendorContact && (
            <Button
              component="a"
              href={`tel:${po.vendorContact}`}
              variant="contained"
              color="success"
              size="small"
              startIcon={<PhoneIcon />}
            >
              Call Vendor ({po.vendorContact})
            </Button>
          )}
        </Paper>

        {/* Amazon / Flipkart Style Visual Stepper */}
        <Box sx={{ mb: 2.5, overflowX: 'auto', pb: 1 }}>
          <Stepper activeStep={currentMeta.stepIndex} alternativeLabel sx={{ minWidth: 500 }}>
            {PO_STATUS_STEPS.map((step) => (
              <Step key={step.key} completed={currentMeta.stepIndex > PO_STATUS_STEPS.indexOf(step) || po.status === 'RECEIVED'}>
                <StepLabel>
                  <Typography variant="caption" fontWeight="bold" display="block">{step.label}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>{step.hiLabel}</Typography>
                </StepLabel>
              </Step>
            ))}
          </Stepper>
        </Box>

        {/* Update Form for Store Incharge / Super Admin */}
        {canEdit && (
          <Paper variant="outlined" sx={{ p: 2, mb: 3, borderRadius: 2.5, borderColor: 'primary.main' }}>
            <Typography variant="subtitle1" fontWeight="bold" color="primary.main" sx={{ mb: 1.5 }}>
              📍 Update Material Location & Vendor Talk
            </Typography>
            {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}

            <Typography variant="caption" color="text.secondary" fontWeight="bold" display="block" sx={{ mb: 0.8 }}>
              1. Material Status Select Karein:
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.8, mb: 2 }}>
              {QUICK_STATUS_CHOICES.map((ch) => {
                const selected = status === ch.key;
                return (
                  <Chip
                    key={ch.key}
                    label={ch.label}
                    clickable
                    color={selected ? (ch.key === 'RECEIVED' ? 'success' : 'primary') : 'default'}
                    variant={selected ? 'filled' : 'outlined'}
                    onClick={() => setStatus(ch.key)}
                    sx={{ fontWeight: selected ? 'bold' : 500 }}
                  />
                );
              })}
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <TextField
                label="2. Abhi Material Kahan Pahucha? (Current Place / Location)"
                value={locationReached}
                onChange={(e) => setLocationReached(e.target.value)}
                placeholder="e.g. Vendor Factory Indore / Jaipur Bypass / Site Gate"
                fullWidth
                size="small"
              />

              <Box>
                <TextField
                  label="3. Kitna Time Aur Lagega? (Estimated Arrival / ETA)"
                  value={etaText}
                  onChange={(e) => setEtaText(e.target.value)}
                  placeholder="e.g. Approx 2 Days, Kal subah 10 baje"
                  fullWidth
                  size="small"
                />
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6, mt: 0.8 }}>
                  {QUICK_ETA_CHIPS.map(chip => (
                    <Chip
                      key={chip}
                      label={chip}
                      size="small"
                      variant="outlined"
                      clickable
                      onClick={() => setEtaText(chip)}
                    />
                  ))}
                </Box>
              </Box>

              <TextField
                label="4. Vendor se kya baat hui? (Remarks / Vehicle No.)"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Vendor ne bataya truck MP09AB1234 nikal gaya hai, kal sham tak site pahuchega"
                fullWidth
                multiline
                rows={2}
                size="small"
              />

              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  variant="contained"
                  color={status === 'RECEIVED' ? 'success' : 'primary'}
                  onClick={handleSaveTracking}
                  disabled={saving}
                  startIcon={saving ? <CircularProgress size={16} color="inherit" /> : (status === 'RECEIVED' ? <CheckCircleIcon /> : <ShippingIcon />)}
                >
                  {saving ? 'Saving...' : (status === 'RECEIVED' ? 'Save & Mark Material Received ✅' : 'Save Live Update with Date & Time')}
                </Button>
              </Box>
            </Box>
          </Paper>
        )}

        {/* Chronological Tracking Timeline */}
        <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1.5 }}>
          🕒 Tracking Timeline History (Date & Time Wise)
        </Typography>

        {(!po.trackingUpdates || po.trackingUpdates.length === 0) ? (
          <Typography variant="body2" color="text.secondary">No tracking updates recorded yet.</Typography>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pl: 1, borderLeft: '3px solid', borderColor: 'primary.main' }}>
            {po.trackingUpdates.map((u, idx) => {
              const meta = getStatusMeta(u.status);
              return (
                <Paper
                  key={u.id || idx}
                  variant="outlined"
                  sx={{ p: 1.5, borderRadius: 2, ml: 1.5, position: 'relative' }}
                >
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <Chip
                      label={meta.hiLabel}
                      size="small"
                      sx={{ fontWeight: 'bold', bgcolor: meta.bg, color: meta.color }}
                    />
                    <Typography variant="caption" color="text.secondary" fontWeight="bold">
                      🕒 {formatDateTimeIST(u.updatedAt)}
                    </Typography>
                  </Box>

                  {u.locationReached && (
                    <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontWeight: 600, mt: 0.5 }}>
                      <LocationIcon fontSize="small" color="primary" />
                      Reached: {u.locationReached}
                    </Typography>
                  )}

                  {u.etaText && (
                    <Typography variant="body2" color="warning.dark" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.3, fontWeight: 500 }}>
                      <ScheduleIcon fontSize="small" />
                      Estimated Time (ETA): {u.etaText}
                    </Typography>
                  )}

                  {u.remarks && (
                    <Typography variant="body2" color="text.primary" sx={{ mt: 0.6 }}>
                      💬 {u.remarks}
                    </Typography>
                  )}

                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.6 }}>
                    Updated by: <b>{u.updatedByName || 'User'}</b>
                  </Typography>
                </Paper>
              );
            })}
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
