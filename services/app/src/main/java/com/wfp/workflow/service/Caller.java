package com.wfp.workflow.service;

import java.util.List;
import java.util.Set;

public record Caller(String username, Set<String> groups, boolean admin) {

    boolean mayActFor(List<String> candidateGroups) {
        return admin || candidateGroups.isEmpty() || candidateGroups.stream().anyMatch(groups::contains);
    }
}
