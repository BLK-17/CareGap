
package com.caregap.controller;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.caregap.model.StaffProfile;
import com.caregap.model.StaffUser;
import com.caregap.repository.StaffUserRepository;
import com.caregap.service.AuthService;

@RestController
@RequestMapping("/api/admin/staff")
public class AdminStaffController {

    private final StaffUserRepository staffUserRepository;
    private final AuthService authService;

    public AdminStaffController(
            StaffUserRepository staffUserRepository,
            AuthService authService) {
        this.staffUserRepository = staffUserRepository;
        this.authService = authService;
    }

    public record CreateStaffRequest(
            String fullName,
            String email,
            String password,
            String role) {}

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<StaffProfile> listStaff() {
        return staffUserRepository.findAll()
                .stream()
                .map(StaffProfile::from)
                .toList();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createStaff(
            @RequestBody CreateStaffRequest request) {
        try {
            if (request == null) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "Request body is required"));
            }

            StaffUser user = authService.registerStaff(
                    request.fullName(),
                    request.email(),
                    request.password(),
                    request.role()
            );

            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(Map.of(
                            "message", "Staff account created successfully",
                            "staff", StaffProfile.from(user)
                    ));

        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", ex.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> deleteStaff(
            @PathVariable Long id,
            org.springframework.security.core.Authentication authentication) {

        String currentEmail = authentication != null ? (String) authentication.getPrincipal() : null;
        if (currentEmail != null) {
            StaffUser currentUser = staffUserRepository.findByEmail(currentEmail).orElse(null);
            if (currentUser != null && currentUser.getId().equals(id)) {
                return ResponseEntity.badRequest()
                        .body(Map.of("error", "You cannot remove your own admin account while signed in"));
            }
        }

        boolean deleted = staffUserRepository.delete(id);
        if (!deleted) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Staff account not found with ID: " + id));
        }

        return ResponseEntity.ok(Map.of(
                "message", "Staff account removed successfully",
                "id", String.valueOf(id)
        ));
    }
}
