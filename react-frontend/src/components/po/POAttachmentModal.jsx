import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, Typography,
  CircularProgress, Alert, IconButton
} from '@mui/material';
import { Close as CloseIcon, Download as DownloadIcon, OpenInNew as OpenInNewIcon, Description as FileIcon } from '@mui/icons-material';
import api from '../../services/api';

export default function POAttachmentModal({ open, onClose, po }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [contentType, setContentType] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let activeUrl = null;
    if (open && po?.id && po?.attachmentId) {
      setLoading(true);
      setError('');
      api.get(`/api/v1/po/${po.id}/attachment`, { responseType: 'blob' })
        .then((res) => {
          const type = res.headers['content-type'] || po.attachmentContentType || res.data.type || 'application/octet-stream';
          setContentType(type);
          activeUrl = URL.createObjectURL(new Blob([res.data], { type }));
          setBlobUrl(activeUrl);
        })
        .catch(() => {
          setError('PO file load nahi ho paayi. Please try downloading.');
        })
        .finally(() => setLoading(false));
    } else {
      setBlobUrl(null);
    }

    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [open, po]);

  const handleDownload = () => {
    if (!blobUrl) return;
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = po?.attachmentFileName || `PO_${po?.poNumber || 'document'}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const isImage = (contentType || '').toLowerCase().startsWith('image/') ||
    /\.(png|jpe?g|webp|gif)$/i.test(po?.attachmentFileName || '');
  const isPdf = (contentType || '').toLowerCase().includes('pdf') ||
    /\.pdf$/i.test(po?.attachmentFileName || '');

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, overflow: 'hidden' }}>
          <FileIcon color="primary" />
          <Box sx={{ overflow: 'hidden' }}>
            <Typography variant="subtitle1" fontWeight="bold" noWrap>
              PO Document — {po?.poNumber}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap display="block">
              {po?.attachmentFileName || 'Attachment'}
            </Typography>
          </Box>
        </Box>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 1.5, minHeight: { xs: 320, sm: 500 }, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover' }}>
        {loading && <CircularProgress />}
        {error && <Alert severity="error">{error}</Alert>}
        {!loading && !error && blobUrl && isImage && (
          <Box
            component="img"
            src={blobUrl}
            alt={po?.attachmentFileName || 'PO Document'}
            sx={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 1, boxShadow: 2 }}
          />
        )}
        {!loading && !error && blobUrl && isPdf && (
          <Box sx={{ width: '100%', height: { xs: '60vh', sm: '70vh' } }}>
            <iframe
              src={blobUrl}
              title="PO PDF Preview"
              style={{ width: '100%', height: '100%', border: 'none', borderRadius: 8 }}
            />
          </Box>
        )}
        {!loading && !error && blobUrl && !isImage && !isPdf && (
          <Box sx={{ textAlign: 'center', p: 3 }}>
            <Typography variant="body1" gutterBottom>
              Preview available nahi hai for {po?.attachmentFileName}.
            </Typography>
            <Button variant="contained" startIcon={<DownloadIcon />} onClick={handleDownload}>
              Download File
            </Button>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.5, flexWrap: 'wrap', gap: 1 }}>
        {blobUrl && (
          <>
            <Button variant="outlined" startIcon={<OpenInNewIcon />} onClick={() => window.open(blobUrl, '_blank', 'noopener,noreferrer')}>
              Open New Tab
            </Button>
            <Button variant="contained" startIcon={<DownloadIcon />} onClick={handleDownload}>
              Download
            </Button>
          </>
        )}
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
