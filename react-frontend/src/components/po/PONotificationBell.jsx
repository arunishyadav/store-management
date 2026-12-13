import React, { useState, useEffect, useCallback } from 'react';
import {
  IconButton, Badge, Tooltip, Popover, Box, Typography, List, ListItem,
  ListItemButton, ListItemText, Divider, Button, Chip
} from '@mui/material';
import { Notifications as NotificationsIcon, LocalShipping as ShippingIcon, DoneAll as DoneAllIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { formatDateTimeIST } from './poConstants';

export default function PONotificationBell() {
  const [anchorEl, setAnchorEl] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const navigate = useNavigate();

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/api/v1/po/notifications');
      setUnreadCount(res.data?.unreadCount || 0);
      setNotifications(res.data?.notifications || []);
    } catch {
      // Fail silently if offline or unauthenticated
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 20000);
    const handleSync = () => fetchNotifications();
    window.addEventListener('po-data-changed', handleSync);
    return () => {
      clearInterval(interval);
      window.removeEventListener('po-data-changed', handleSync);
    };
  }, [fetchNotifications]);

  const handleOpen = (e) => {
    setAnchorEl(e.currentTarget);
    fetchNotifications();
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleClickNotif = async (notif) => {
    try {
      if (notif.unread) {
        await api.post(`/api/v1/po/notifications/${notif.id}/read`);
        fetchNotifications();
      }
    } catch {
      // ignore
    }
    handleClose();
    navigate(`/po-tracker${notif.poId ? `?poId=${notif.poId}` : ''}`);
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post('/api/v1/po/notifications/read-all');
      fetchNotifications();
    } catch {
      // ignore
    }
  };

  const open = Boolean(anchorEl);

  return (
    <>
      <Tooltip title="PO Notifications">
        <IconButton color="inherit" onClick={handleOpen} size="small" sx={{ p: 1, borderRadius: 2 }}>
          <Badge badgeContent={unreadCount} color="error" max={99}>
            <NotificationsIcon sx={{ color: unreadCount > 0 ? '#ea580c' : 'inherit' }} />
          </Badge>
        </IconButton>
      </Tooltip>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        PaperProps={{ sx: { width: { xs: 320, sm: 390 }, maxHeight: 480, borderRadius: 2.5, boxShadow: 6 } }}
      >
        <Box sx={{ p: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid', borderColor: 'divider' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ShippingIcon color="primary" fontSize="small" />
            <Typography variant="subtitle1" fontWeight="bold">PO Notifications</Typography>
            {unreadCount > 0 && <Chip label={`${unreadCount} New`} size="small" color="error" sx={{ height: 20, fontSize: '0.7rem' }} />}
          </Box>
          {unreadCount > 0 && (
            <Button size="small" startIcon={<DoneAllIcon fontSize="small" />} onClick={handleMarkAllRead}>
              Mark all read
            </Button>
          )}
        </Box>

        {notifications.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              Abhi koi PO notification nahi hai.
            </Typography>
          </Box>
        ) : (
          <List dense disablePadding sx={{ maxHeight: 360, overflowY: 'auto' }}>
            {notifications.map((n) => (
              <React.Fragment key={n.id}>
                <ListItem disablePadding>
                  <ListItemButton
                    onClick={() => handleClickNotif(n)}
                    sx={{
                      alignItems: 'flex-start',
                      py: 1.2,
                      px: 1.5,
                      backgroundColor: n.unread ? 'rgba(2, 132, 199, 0.08)' : 'transparent',
                    }}
                  >
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                          <Typography variant="body2" fontWeight={n.unread ? 'bold' : 600} color={n.unread ? 'primary.main' : 'text.primary'}>
                            {n.title}
                          </Typography>
                          {n.unread && <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'error.main', flexShrink: 0 }} />}
                        </Box>
                      }
                      secondary={
                        <Box sx={{ mt: 0.4 }}>
                          <Typography variant="caption" color="text.secondary" display="block" sx={{ fontWeight: 500 }}>
                            📍 {n.stateName} • {n.siteName}
                          </Typography>
                          <Typography variant="caption" color="text.primary" display="block" sx={{ mt: 0.2 }}>
                            {n.message}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.3, fontSize: '0.68rem' }}>
                            🕒 {formatDateTimeIST(n.createdAt)}
                          </Typography>
                        </Box>
                      }
                    />
                  </ListItemButton>
                </ListItem>
                <Divider component="li" />
              </React.Fragment>
            ))}
          </List>
        )}

        <Box sx={{ p: 1, textAlign: 'center', borderTop: '1px solid', borderColor: 'divider' }}>
          <Button size="small" fullWidth onClick={() => { handleClose(); navigate('/po-tracker'); }}>
            Open PO Tracker →
          </Button>
        </Box>
      </Popover>
    </>
  );
}
