
package com.caregap.model;

public record StaffProfile(
        Long id,
        String fullName,
        String email,
        String role
) {
    public static StaffProfile from(StaffUser user) {
        return new StaffProfile(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole()
        );
    }
}
