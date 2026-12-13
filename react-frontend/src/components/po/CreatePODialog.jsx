import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, Typography,
  TextField, Grid, FormControl, InputLabel, Select, MenuItem, Autocomplete,
  IconButton, Divider, Paper, Alert, Chip, CircularProgress
} from '@mui/material';
import {
  Close as CloseIcon, Add as AddIcon, DeleteOutline as DeleteIcon,
  CloudUpload as UploadIcon, Description as FileIcon
} from '@mui/icons-material';
import api from '../../services/api';
import { INDIAN_STATES, UNIT_OPTIONS, notifyPODataChanged } from './poConstants';

const EMPTY_ITEM = () => ({
  id: null,
  materialName: '',
  materialDetails: '',
  orderedQuantity: '',
  unit: 'Kg',
});

export default function CreatePODialog({ open, onClose, locations = [], editingPO = null, onSaved }) {
  const fileInputRef = useRef(null);

  const [poNumber, setPoNumber] = useState('');
  const [poDate, setPoDate] = useState(new Date().toISOString().slice(0, 10));
  const [vendorName, setVendorName] = useState('');
  const [vendorContact, setVendorContact] = useState('');
  const [stateName, setStateName] = useState('Madhya Pradesh');
  const [siteName, setSiteName] = useState('');
  const [generalRemarks, setGeneralRemarks] = useState('');
  const [initialStatus, setInitialStatus] = useState('ORDER_PLACED');
  const [items, setItems] = useState([EMPTY_ITEM()]);

  const [file, setFile] = useState(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setFile(null);
    setFilePreviewUrl(null);
    if (editingPO) {
      setPoNumber(editingPO.poNumber || '');
      setPoDate(editingPO.poDate ? String(editingPO.poDate).slice(0, 10) : new Date().toISOString().slice(0, 10));
      setVendorName(editingPO.vendorName || '');
      setVendorContact(editingPO.vendorContact || '');
      setStateName(editingPO.stateName || 'Madhya Pradesh');
      setSiteName(editingPO.siteName || '');
      setGeneralRemarks(editingPO.generalRemarks || '');
      setInitialStatus(editingPO.status || 'ORDER_PLACED');
      setItems(
        editingPO.items && editingPO.items.length > 0
          ? editingPO.items.map(it => ({
              id: it.id,
              materialName: it.materialName || '',
              materialDetails: it.materialDetails || '',
              orderedQuantity: it.orderedQuantity ?? '',
              unit: it.unit || 'Kg',
              receivedQuantity: it.receivedQuantity ?? 0,
              received: Boolean(it.received),
            }))
          : [EMPTY_ITEM()]
      );
    } else {
      setPoNumber('');
      setPoDate(new Date().toISOString().slice(0, 10));
      setVendorName('');
      setVendorContact('');
      setStateName('Madhya Pradesh');
      setSiteName('');
      setGeneralRemarks('');
      setInitialStatus('ORDER_PLACED');
      setItems([EMPTY_ITEM()]);
    }
  }, [open, editingPO]);

  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    };
  }, [filePreviewUrl]);

  // Existing sites under selected State from backend locations
  const sitesForState = useMemo(() => {
    const map = new Map();
    locations.forEach(loc => {
      const lState = (loc.stateName || loc.name || '').trim();
      if (lState.toLowerCase() === (stateName || '').trim().toLowerCase()) {
        const sName = (loc.siteName || loc.name || 'Main Site').trim();
        if (sName && !map.has(sName.toLowerCase())) {
          map.set(sName.toLowerCase(), { label: sName, locationId: loc.id });
        }
      }
    });
    return Array.from(map.values());
  }, [locations, stateName]);

  const handleSelectedFile = (selectedFile) => {
    if (!selectedFile) return;
    const okType = selectedFile.type === 'application/pdf' ||
      selectedFile.type.startsWith('image/') ||
      /\.(pdf|png|jpe?g|webp)$/i.test(selectedFile.name);
    if (!okType) {
      setError('Sirf PDF ya Image (JPG, PNG, WEBP) file upload karein.');
      return;
    }
    if (selectedFile.size > 20 * 1024 * 1024) {
      setError('File size 20 MB se kam honi chahiye.');
      return;
    }
    setError('');
    setFile(selectedFile);
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    if (selectedFile.type.startsWith('image/')) {
      setFilePreviewUrl(URL.createObjectURL(selectedFile));
    } else {
      setFilePreviewUrl(null);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      handleSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const updateItem = (idx, field, val) => {
    setItems(prev => prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)));
  };

  const addItemRow = () => {
    setItems(prev => [...prev, EMPTY_ITEM()]);
  };

  const removeItemRow = (idx) => {
    setItems(prev => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSubmit = async () => {
    setError('');
    if (!poNumber.trim()) {
      setError('Please enter PO Number.');
      return;
    }
    if (!vendorName.trim()) {
      setError('Please enter Vendor Name.');
      return;
    }
    if (!stateName.trim() || !siteName.trim()) {
      setError('Please select State and enter/select Site Name.');
      return;
    }

    const validItems = items
      .filter(it => it.materialName && it.materialName.trim())
      .map(it => ({
        id: it.id || null,
        materialName: it.materialName.trim(),
        materialDetails: (it.materialDetails || '').trim(),
        unit: it.unit || 'Nos',
        orderedQuantity: Number(it.orderedQuantity) || 0,
        receivedQuantity: it.receivedQuantity ?? 0,
        received: it.received ?? false,
      }));

    if (validItems.length === 0) {
      setError('Please add at least one Material with quantity.');
      return;
    }

    const matchedLoc = sitesForState.find(s => s.label.toLowerCase() === siteName.trim().toLowerCase());

    const payload = {
      poNumber: poNumber.trim(),
      poDate: poDate || null,
      vendorName: vendorName.trim(),
      vendorContact: vendorContact.trim(),
      stateName: stateName.trim(),
      siteName: siteName.trim(),
      locationId: matchedLoc ? matchedLoc.locationId : null,
      generalRemarks: generalRemarks.trim(),
      initialStatus,
      items: validItems,
    };

    const formData = new FormData();
    formData.append('po', JSON.stringify(payload));
    if (file) {
      formData.append('file', file);
    }

    setSaving(true);
    try {
      const res = editingPO
        ? await api.put(`/api/v1/po/${editingPO.id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
        : await api.post('/api/v1/po', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      notifyPODataChanged();
      if (onSaved) onSaved(res.data);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'PO save nahi ho paaya. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
        <Box>
          <Typography variant="h6" fontWeight="bold">
            {editingPO ? `✏️ Edit PO — ${editingPO.poNumber}` : '📦 Create New Purchase Order (PO)'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Save karne par assigned State & Site ke Store Incharge ko automatic notification jayega.
          </Typography>
        </Box>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <Divider />

      <DialogContent sx={{ pt: 2 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <TextField
              label="PO Number *"
              value={poNumber}
              onChange={(e) => setPoNumber(e.target.value)}
              placeholder="e.g. PO-2026-001"
              fullWidth
              size="small"
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="PO Date"
              type="date"
              value={poDate}
              onChange={(e) => setPoDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
              size="small"
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              label="Vendor Name *"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="e.g. Shree Balaji Steels"
              fullWidth
              size="small"
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Vendor Contact Number"
              value={vendorContact}
              onChange={(e) => setVendorContact(e.target.value)}
              placeholder="e.g. 9876543210"
              fullWidth
              size="small"
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <FormControl fullWidth size="small">
              <InputLabel>Assigned State *</InputLabel>
              <Select
                label="Assigned State *"
                value={stateName}
                onChange={(e) => {
                  setStateName(e.target.value);
                  setSiteName('');
                }}
              >
                {INDIAN_STATES.map(st => (
                  <MenuItem key={st} value={st}>{st}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={6}>
            <Autocomplete
              freeSolo
              options={sitesForState.map(s => s.label)}
              value={siteName}
              onInputChange={(e, newVal) => setSiteName(newVal || '')}
              onChange={(e, newVal) => setSiteName(newVal || '')}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Site Name (Select or Type) *"
                  placeholder="e.g. Phalodi Site, Barmer Site"
                  size="small"
                  helperText={sitesForState.length > 0 ? `Registered sites: ${sitesForState.map(s => s.label).join(', ')}` : 'Type site name for this state'}
                />
              )}
            />
          </Grid>

          {!editingPO && (
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small">
                <InputLabel>Initial Dispatch Status</InputLabel>
                <Select
                  label="Initial Dispatch Status"
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value)}
                >
                  <MenuItem value="ORDER_PLACED">PO Created (Order Placed)</MenuItem>
                  <MenuItem value="NOT_DISPATCHED">Abhi Nikla Nahi (Not Dispatched)</MenuItem>
                  <MenuItem value="DISPATCHED">Material Nikal Gaya (Dispatched)</MenuItem>
                  <MenuItem value="IN_TRANSIT">Raste Mein Hai (In Transit)</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          )}

          <Grid item xs={12} sm={editingPO ? 12 : 6}>
            <TextField
              label="General PO Notes / Remarks"
              value={generalRemarks}
              onChange={(e) => setGeneralRemarks(e.target.value)}
              placeholder="e.g. Urgent requirement, unloading crane at gate"
              fullWidth
              size="small"
            />
          </Grid>
        </Grid>

        {/* Material Items Section */}
        <Box sx={{ mt: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Typography variant="subtitle2" fontWeight="bold" color="primary.main">
              🧱 Material Details ({items.length})
            </Typography>
            <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={addItemRow}>
              Add Material
            </Button>
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {items.map((item, idx) => (
              <Paper key={idx} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <Grid container spacing={1.5} alignItems="center">
                  <Grid item xs={12} sm={4}>
                    <TextField
                      label="Material Name *"
                      value={item.materialName}
                      onChange={(e) => updateItem(idx, 'materialName', e.target.value)}
                      placeholder="e.g. 8mm TMT Bar"
                      fullWidth
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={6} sm={2.5}>
                    <TextField
                      label="Quantity *"
                      type="number"
                      inputProps={{ min: 0, step: 'any' }}
                      value={item.orderedQuantity}
                      onChange={(e) => updateItem(idx, 'orderedQuantity', e.target.value)}
                      placeholder="5000"
                      fullWidth
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={6} sm={2}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Unit</InputLabel>
                      <Select
                        label="Unit"
                        value={item.unit}
                        onChange={(e) => updateItem(idx, 'unit', e.target.value)}
                      >
                        {UNIT_OPTIONS.map(u => <MenuItem key={u} value={u}>{u}</MenuItem>)}
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={10} sm={2.8}>
                    <TextField
                      label="Specs / Details"
                      value={item.materialDetails}
                      onChange={(e) => updateItem(idx, 'materialDetails', e.target.value)}
                      placeholder="Grade / Size"
                      fullWidth
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={2} sm={0.7} sx={{ textAlign: 'right' }}>
                    <IconButton
                      color="error"
                      size="small"
                      disabled={items.length <= 1}
                      onClick={() => removeItemRow(idx)}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Grid>
                </Grid>
              </Paper>
            ))}
          </Box>
        </Box>

        {/* Drag & Drop PO PDF / Image Upload */}
        <Box sx={{ mt: 3 }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" sx={{ mb: 1 }}>
            📎 PO PDF / Image Upload (Drag & Drop)
          </Typography>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/*"
            style={{ display: 'none' }}
            onChange={(e) => handleSelectedFile(e.target.files?.[0])}
          />
          <Box
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            sx={{
              border: '2px dashed',
              borderColor: isDragging ? 'primary.main' : 'divider',
              bgcolor: isDragging ? 'rgba(2, 132, 199, 0.08)' : 'action.hover',
              borderRadius: 2.5,
              p: 2.5,
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'all 0.2s',
              '&:hover': { borderColor: 'primary.main' }
            }}
          >
            <UploadIcon sx={{ fontSize: 38, color: 'primary.main', mb: 0.5 }} />
            <Typography variant="body2" fontWeight="bold">
              Drag & Drop PO PDF or Image here, or Click to Select File
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block">
              PDF, JPG, PNG, WEBP allowed (Max 20 MB)
            </Typography>
          </Box>

          {(file || editingPO?.attachmentFileName) && (
            <Paper variant="outlined" sx={{ mt: 1.5, p: 1.2, borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, overflow: 'hidden' }}>
                {filePreviewUrl ? (
                  <Box component="img" src={filePreviewUrl} alt="Preview" sx={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 1 }} />
                ) : (
                  <FileIcon color="primary" />
                )}
                <Box sx={{ overflow: 'hidden' }}>
                  <Typography variant="body2" fontWeight="bold" noWrap>
                    {file ? file.name : editingPO?.attachmentFileName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {file ? `${(file.size / 1024).toFixed(1)} KB (New Upload)` : 'Existing attached file'}
                  </Typography>
                </Box>
              </Box>
              {file && (
                <Chip label="Remove" size="small" color="error" variant="outlined" onClick={() => { setFile(null); setFilePreviewUrl(null); }} />
              )}
            </Paper>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, borderTop: '1px solid', borderColor: 'divider' }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={saving}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}
        >
          {saving ? 'Saving...' : (editingPO ? 'Save Changes' : 'Save PO & Send Notification')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
