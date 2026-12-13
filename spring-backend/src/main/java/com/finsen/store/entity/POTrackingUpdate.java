package com.finsen.store.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "po_tracking_updates")
public class POTrackingUpdate {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "po_id", nullable = false)
    @JsonIgnore
    private PurchaseOrder purchaseOrder;

    @Column(nullable = false)
    private String status;

    private String locationReached;

    private String etaText;

    @Column(length = 2000)
    private String remarks;

    private String updatedByName;

    private String updatedByRole;

    private LocalDateTime updatedAt;

    public POTrackingUpdate() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public PurchaseOrder getPurchaseOrder() { return purchaseOrder; }
    public void setPurchaseOrder(PurchaseOrder purchaseOrder) { this.purchaseOrder = purchaseOrder; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getLocationReached() { return locationReached; }
    public void setLocationReached(String locationReached) { this.locationReached = locationReached; }

    public String getEtaText() { return etaText; }
    public void setEtaText(String etaText) { this.etaText = etaText; }

    public String getRemarks() { return remarks; }
    public void setRemarks(String remarks) { this.remarks = remarks; }

    public String getUpdatedByName() { return updatedByName; }
    public void setUpdatedByName(String updatedByName) { this.updatedByName = updatedByName; }

    public String getUpdatedByRole() { return updatedByRole; }
    public void setUpdatedByRole(String updatedByRole) { this.updatedByRole = updatedByRole; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
