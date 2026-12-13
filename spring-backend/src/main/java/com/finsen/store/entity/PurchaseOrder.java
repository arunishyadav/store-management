package com.finsen.store.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "purchase_orders")
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class PurchaseOrder {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String poNumber;

    private LocalDate poDate;

    @Column(nullable = false)
    private String vendorName;

    private String vendorContact;

    @Column(nullable = false)
    private String stateName;

    @Column(nullable = false)
    private String siteName;

    private UUID locationId;

    @Column(length = 2000)
    private String generalRemarks;

    @Column(nullable = false)
    private String status = "ORDER_PLACED";

    private String currentLocation;

    private String etaText;

    @Column(length = 1000)
    private String lastTrackingRemarks;

    private LocalDateTime lastTrackedAt;

    private String lastTrackedBy;

    private LocalDateTime receivedAt;

    private String receivedBy;

    private UUID attachmentId;

    private String attachmentFileName;

    private String attachmentContentType;

    private String createdBy;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    @OneToMany(mappedBy = "purchaseOrder", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @OrderBy("sortOrder ASC")
    private List<PurchaseOrderItem> items = new ArrayList<>();

    @OneToMany(mappedBy = "purchaseOrder", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @OrderBy("updatedAt DESC")
    private List<POTrackingUpdate> trackingUpdates = new ArrayList<>();

    public PurchaseOrder() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getPoNumber() { return poNumber; }
    public void setPoNumber(String poNumber) { this.poNumber = poNumber; }

    public LocalDate getPoDate() { return poDate; }
    public void setPoDate(LocalDate poDate) { this.poDate = poDate; }

    public String getVendorName() { return vendorName; }
    public void setVendorName(String vendorName) { this.vendorName = vendorName; }

    public String getVendorContact() { return vendorContact; }
    public void setVendorContact(String vendorContact) { this.vendorContact = vendorContact; }

    public String getStateName() { return stateName; }
    public void setStateName(String stateName) { this.stateName = stateName; }

    public String getSiteName() { return siteName; }
    public void setSiteName(String siteName) { this.siteName = siteName; }

    public UUID getLocationId() { return locationId; }
    public void setLocationId(UUID locationId) { this.locationId = locationId; }

    public String getGeneralRemarks() { return generalRemarks; }
    public void setGeneralRemarks(String generalRemarks) { this.generalRemarks = generalRemarks; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getCurrentLocation() { return currentLocation; }
    public void setCurrentLocation(String currentLocation) { this.currentLocation = currentLocation; }

    public String getEtaText() { return etaText; }
    public void setEtaText(String etaText) { this.etaText = etaText; }

    public String getLastTrackingRemarks() { return lastTrackingRemarks; }
    public void setLastTrackingRemarks(String lastTrackingRemarks) { this.lastTrackingRemarks = lastTrackingRemarks; }

    public LocalDateTime getLastTrackedAt() { return lastTrackedAt; }
    public void setLastTrackedAt(LocalDateTime lastTrackedAt) { this.lastTrackedAt = lastTrackedAt; }

    public String getLastTrackedBy() { return lastTrackedBy; }
    public void setLastTrackedBy(String lastTrackedBy) { this.lastTrackedBy = lastTrackedBy; }

    public LocalDateTime getReceivedAt() { return receivedAt; }
    public void setReceivedAt(LocalDateTime receivedAt) { this.receivedAt = receivedAt; }

    public String getReceivedBy() { return receivedBy; }
    public void setReceivedBy(String receivedBy) { this.receivedBy = receivedBy; }

    public UUID getAttachmentId() { return attachmentId; }
    public void setAttachmentId(UUID attachmentId) { this.attachmentId = attachmentId; }

    public String getAttachmentFileName() { return attachmentFileName; }
    public void setAttachmentFileName(String attachmentFileName) { this.attachmentFileName = attachmentFileName; }

    public String getAttachmentContentType() { return attachmentContentType; }
    public void setAttachmentContentType(String attachmentContentType) { this.attachmentContentType = attachmentContentType; }

    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public List<PurchaseOrderItem> getItems() { return items; }
    public void setItems(List<PurchaseOrderItem> items) { this.items = items; }

    public List<POTrackingUpdate> getTrackingUpdates() { return trackingUpdates; }
    public void setTrackingUpdates(List<POTrackingUpdate> trackingUpdates) { this.trackingUpdates = trackingUpdates; }

    @Transient
    public double getTotalOrderedQty() {
        if (items == null) return 0.0;
        return items.stream().mapToDouble(i -> i.getOrderedQuantity() != null ? i.getOrderedQuantity() : 0.0).sum();
    }

    @Transient
    public double getTotalReceivedQty() {
        if (items == null) return 0.0;
        return items.stream().mapToDouble(i -> i.getReceivedQuantity() != null ? i.getReceivedQuantity() : 0.0).sum();
    }

    @Transient
    public double getTotalPendingQty() {
        return Math.max(0.0, getTotalOrderedQty() - getTotalReceivedQty());
    }
}
