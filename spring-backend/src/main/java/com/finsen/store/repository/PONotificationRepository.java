package com.finsen.store.repository;

import com.finsen.store.entity.PONotification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PONotificationRepository extends JpaRepository<PONotification, UUID> {
    List<PONotification> findAllByOrderByCreatedAtDesc();
    List<PONotification> findByPoId(UUID poId);
}
