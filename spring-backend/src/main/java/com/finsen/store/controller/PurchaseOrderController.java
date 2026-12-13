package com.finsen.store.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.finsen.store.dto.PurchaseOrderDTOs.*;
import com.finsen.store.entity.POAttachment;
import com.finsen.store.entity.PurchaseOrder;
import com.finsen.store.entity.User;
import com.finsen.store.service.PurchaseOrderService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/po")
@CrossOrigin(origins = "*", maxAge = 3600)
@PreAuthorize("isAuthenticated()")
public class PurchaseOrderController {

    @Autowired
    private PurchaseOrderService poService;

    @Autowired
    private ObjectMapper objectMapper;

    private User getUser(Authentication auth) {
        return (User) auth.getPrincipal();
    }

    @GetMapping
    public ResponseEntity<List<PurchaseOrder>> listPOs(
        Authentication auth,
        @RequestParam(required = false) String stateName,
        @RequestParam(required = false) String siteName,
        @RequestParam(required = false) UUID locationId,
        @RequestParam(required = false) String search,
        @RequestParam(required = false) String status
    ) {
        return ResponseEntity.ok(poService.getPurchaseOrders(getUser(auth), stateName, siteName, locationId, search, status));
    }

    @GetMapping("/summary")
    public ResponseEntity<POSummaryResponse> getSummary(
        Authentication auth,
        @RequestParam(required = false) String stateName,
        @RequestParam(required = false) String siteName,
        @RequestParam(required = false) UUID locationId,
        @RequestParam(required = false) String search
    ) {
        return ResponseEntity.ok(poService.getSummary(getUser(auth), stateName, siteName, locationId, search));
    }

    @GetMapping("/{id:[0-9a-fA-F-]{36}}")
    public ResponseEntity<?> getPO(Authentication auth, @PathVariable UUID id) {
        try {
            return ResponseEntity.ok(poService.getPurchaseOrderById(id, getUser(auth)));
        } catch (SecurityException e) {
            return ResponseEntity.status(403).body(Map.of("message", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(404).body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<?> createPO(
        Authentication auth,
        @RequestPart("po") String poJson,
        @RequestPart(value = "file", required = false) MultipartFile file
    ) {
        try {
            CreatePORequest req = objectMapper.readValue(poJson, CreatePORequest.class);
            PurchaseOrder saved = poService.createPO(req, file, getUser(auth));
            return ResponseEntity.ok(saved);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("message", "Failed to create PO: " + e.getMessage()));
        }
    }

    @PutMapping(value = "/{id:[0-9a-fA-F-]{36}}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<?> updatePO(
        Authentication auth,
        @PathVariable UUID id,
        @RequestPart("po") String poJson,
        @RequestPart(value = "file", required = false) MultipartFile file
    ) {
        try {
            CreatePORequest req = objectMapper.readValue(poJson, CreatePORequest.class);
            PurchaseOrder updated = poService.updatePO(id, req, file, getUser(auth));
            return ResponseEntity.ok(updated);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("message", "Failed to update PO: " + e.getMessage()));
        }
    }

    @DeleteMapping("/{id:[0-9a-fA-F-]{36}}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<?> deletePO(@PathVariable UUID id) {
        try {
            poService.deletePO(id);
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(404).body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping("/{id:[0-9a-fA-F-]{36}}/tracking")
    @PreAuthorize("hasRole('SUPER_ADMIN') or hasRole('STORE_INCHARGE')")
    public ResponseEntity<?> addTrackingUpdate(
        Authentication auth,
        @PathVariable UUID id,
        @RequestBody TrackingUpdateRequest req
    ) {
        try {
            return ResponseEntity.ok(poService.addTrackingUpdate(id, req, getUser(auth)));
        } catch (SecurityException e) {
            return ResponseEntity.status(403).body(Map.of("message", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping("/{id:[0-9a-fA-F-]{36}}/receive")
    @PreAuthorize("hasRole('SUPER_ADMIN') or hasRole('STORE_INCHARGE')")
    public ResponseEntity<?> receiveItems(
        Authentication auth,
        @PathVariable UUID id,
        @RequestBody ReceiveRequest req
    ) {
        try {
            return ResponseEntity.ok(poService.receiveItems(id, req, getUser(auth)));
        } catch (SecurityException e) {
            return ResponseEntity.status(403).body(Map.of("message", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/{id:[0-9a-fA-F-]{36}}/attachment")
    public ResponseEntity<?> getAttachment(Authentication auth, @PathVariable UUID id) {
        try {
            POAttachment att = poService.getAttachmentForPO(id, getUser(auth));
            if (att == null || att.getData() == null) {
                return ResponseEntity.notFound().build();
            }
            MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
            if (att.getContentType() != null && !att.getContentType().isBlank()) {
                try {
                    mediaType = MediaType.parseMediaType(att.getContentType());
                } catch (Exception ignored) {}
            }
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(mediaType);
            headers.setContentDisposition(
                ContentDisposition.inline()
                    .filename(att.getFileName() != null ? att.getFileName() : "PO_Document", StandardCharsets.UTF_8)
                    .build()
            );
            return ResponseEntity.ok().headers(headers).body(att.getData());
        } catch (SecurityException e) {
            return ResponseEntity.status(403).body(Map.of("message", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(404).body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/notifications")
    public ResponseEntity<NotificationListResponse> getNotifications(Authentication auth) {
        return ResponseEntity.ok(poService.getNotifications(getUser(auth)));
    }

    @PostMapping("/notifications/{notifId:[0-9a-fA-F-]{36}}/read")
    public ResponseEntity<?> markRead(Authentication auth, @PathVariable UUID notifId) {
        poService.markNotificationRead(notifId, getUser(auth));
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PostMapping("/notifications/read-all")
    public ResponseEntity<?> markAllRead(Authentication auth) {
        poService.markAllNotificationsRead(getUser(auth));
        return ResponseEntity.ok(Map.of("success", true));
    }
}
