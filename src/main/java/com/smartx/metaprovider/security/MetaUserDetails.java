package com.smartx.metaprovider.security;

import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.User;

import java.util.Collection;

@Getter
public class MetaUserDetails extends User {

    private final String wabaId;

    public MetaUserDetails(String username, String wabaId,
                           Collection<? extends GrantedAuthority> authorities) {
        super(username, "", authorities);
        this.wabaId = wabaId;
    }
}
