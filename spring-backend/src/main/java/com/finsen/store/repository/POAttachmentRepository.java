package com.finsen.store.repository;

import com.finsen.store.entity.POAttachment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface POAttachmentRepository extends JpaRepository<POAttachment, UUID> {
}
