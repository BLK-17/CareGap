package com.caregap.service;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.caregap.model.StaffUser;
import com.caregap.repository.StaffUserRepository;

@Service
public class AuthService {

    private final StaffUserRepository staffUserRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(
            StaffUserRepository staffUserRepository,
            PasswordEncoder passwordEncoder) {
        this.staffUserRepository = staffUserRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public StaffUser registerStaff(
            String fullName,
            String email,
            String password,
            String role) {

        String normalizedEmail = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        String normalizedRole = role == null ? "" : role.trim().toUpperCase(Locale.ROOT);

        if (fullName == null || fullName.isBlank() || fullName.trim().length() > 150) {
            throw new IllegalArgumentException("Full name must contain 1 to 150 characters");
        }

        if (normalizedEmail.isBlank() || !normalizedEmail.contains("@") || normalizedEmail.length() > 255) {
            throw new IllegalArgumentException("A valid email is required");
        }

        if (password == null || password.length() < 12) {
            throw new IllegalArgumentException(
                    "Password must contain at least 12 characters");
        }

        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("Password cannot exceed 72 UTF-8 bytes");
        }

        if (!normalizedRole.matches(
                "DOCTOR|COORDINATOR|SCHEDULER|REFERRAL_STAFF|ADMIN")) {
            throw new IllegalArgumentException("Invalid staff role");
        }

        if (staffUserRepository.existsByEmail(normalizedEmail)) {
            throw new IllegalArgumentException(
                    "An account with this email already exists");
        }

        StaffUser user = new StaffUser();
        user.setFullName(fullName.trim());
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setRole(normalizedRole);
        user.setActive(true);

        StaffUser savedUser;
        try {
            savedUser = staffUserRepository.save(user);
        } catch (DuplicateKeyException ex) {
            throw new IllegalArgumentException("An account with this email already exists", ex);
        }

        // Never return the password hash to the caller.
        savedUser.setPasswordHash(null);
        return savedUser;
    }
}
