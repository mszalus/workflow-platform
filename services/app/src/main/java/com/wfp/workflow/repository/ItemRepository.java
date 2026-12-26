package com.wfp.workflow.repository;

import com.wfp.workflow.entity.Item;
import com.wfp.workflow.entity.ItemType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ItemRepository extends JpaRepository<Item, UUID>, JpaSpecificationExecutor<Item> {

    Optional<Item> findByKey(String key);

    @Lock(LockModeType.OPTIMISTIC)
    @Query("select i from Item i where i.key = :key")
    Optional<Item> findByKeyRequiringNoOverlappingChange(String key);

    boolean existsByType(ItemType type);
    List<Item> findByTypeWorkflowKeyAndStatusKeyNot(String workflowKey, String statusKey);
}
