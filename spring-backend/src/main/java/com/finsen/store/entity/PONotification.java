package com.finsen.store.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "po_notifications")
public class PONotification {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private UUID poId;

    private String poNumber;

    private UUID locationId;

    private String stateName;

    private String siteName;

    /**
     * Audience scope: "SITE" (for assigned site Store Incharge / Viewer) or "ADMIN" (tracking updates for Super Admin)
     */
    private String audience = "SITE";

    private String title;

    @Column(length = 1000)
    private String message;

    /**
     * Pipe-delimited userIds who have read this notification, e.g. "|admin|Narayan@321|"
     */
    @Column(length = 4000)
    private String readByUsers = "";

    private LocalDateTime createdAt;

    public PONotification() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public UUID getPoId() { return poId; }
    public void setPoId(UUID poId) { this.poId = poId; }

    public String getPoNumber() { return poNumber; }
    public void setPoNumber(String poNumber) { this.poNumber = poNumber; }

    public UUID getLocationId() { return locationId; }
    public void setLocationId(UUID locationId) { this.locationId = locationId; }

    public String getStateName() { return stateName; }
    public void setStateName(String stateName) { this.stateName = stateName; }

    public String getSiteName() { return siteName; }
    public void setSiteName(String siteName) { this.siteName = siteName; }

    public String getAudience() { return audience; }
    public void setAudience(String audience) { this.audience = audience; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }

    public String getReadByUsers() { return readByUsers; }
    public void setReadByUsers(String readByUsers) { this.readByUsers = readByUsers; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public boolean isReadBy(String userId) {
        if (userId == null || readByUsers == null) return false;
        return readByUsers.contains("|" + userId.toLowerCase() + "|");
    }

    public void markReadBy(String userId) {
        if (userId == null || userId.isBlank()) return;
        String token = "|" + userId.toLowerCase() + "|";
        if (readByUsers == null) readByUsers = "";
        if (!readByUsers.contains(token)) {
            readByUsers = readByUsers + token;
        }
    }
}
