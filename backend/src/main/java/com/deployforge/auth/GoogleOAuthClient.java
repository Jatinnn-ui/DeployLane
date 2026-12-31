package com.deployforge.auth;

import com.deployforge.common.error.ErrorCode;
import com.deployforge.common.error.Exceptions.BadRequestException;
import com.deployforge.common.error.Exceptions.ExternalServiceException;
import com.deployforge.config.DeployForgeProperties;
import com.deployforge.config.HttpClientConfig;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Google OAuth 2.0 authorization-code flow: builds the authorize URL, exchanges the code for a
 * token, and fetches the OpenID Connect userinfo profile.
 */
@Component
public class GoogleOAuthClient {

    private static final Logger log = LoggerFactory.getLogger(GoogleOAuthClient.class);

    private final RestClient restClient;
    private final DeployForgeProperties properties;

    public GoogleOAuthClient(
            @Qualifier(HttpClientConfig.GOOGLE_OAUTH_CLIENT) RestClient restClient,
            DeployForgeProperties properties) {
        this.restClient = restClient;
        this.properties = properties;
    }

    public String callbackUrl() {
        return properties.publicBackendUrl() + "/api/v1/auth/google/callback";
    }

    public URI authorizeUri(String state) {
        DeployForgeProperties.Google google = properties.google();
        String url =
                google.oauthAuthorizeUrl()
                        + "?client_id="
                        + encode(google.clientId())
                        + "&redirect_uri="
                        + encode(callbackUrl())
                        + "&response_type=code"
                        + "&scope="
                        + encode(google.scopes().replace(',', ' '))
                        + "&state="
                        + encode(state)
                        + "&access_type=online"
                        + "&prompt=select_account";
        return URI.create(url);
    }

    /** Exchanges an authorization code for an access token. */
    public GoogleTokenResponse exchangeCode(String code) {
        DeployForgeProperties.Google google = properties.google();
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("client_id", google.clientId());
        form.add("client_secret", google.clientSecret());
        form.add("code", code);
        form.add("redirect_uri", callbackUrl());
        form.add("grant_type", "authorization_code");

        GoogleTokenResponse response;
        try {
            response =
                    restClient
                            .post()
                            .uri(google.oauthTokenUrl())
                            .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                            .body(form)
                            .retrieve()
                            .body(GoogleTokenResponse.class);
        } catch (RestClientException e) {
            log.warn("google_token_exchange_transport_failure reason={}", e.getMessage());
            throw new ExternalServiceException(
                    ErrorCode.GITHUB_OAUTH_ERROR, "Google could not be reached to complete the login", e);
        }

        if (response == null) {
            throw new ExternalServiceException(
                    ErrorCode.GITHUB_OAUTH_ERROR, "Google returned an empty token response");
        }
        if (response.error() != null) {
            log.warn("google_token_exchange_rejected error={}", response.error());
            throw new BadRequestException(
                    ErrorCode.GITHUB_OAUTH_ERROR,
                    "Google rejected the login: "
                            + (response.errorDescription() == null
                                    ? response.error()
                                    : response.errorDescription()));
        }
        if (response.accessToken() == null || response.accessToken().isBlank()) {
            throw new ExternalServiceException(
                    ErrorCode.GITHUB_OAUTH_ERROR, "Google did not return an access token");
        }
        return response;
    }

    /** Fetches the authenticated user's OpenID Connect profile. */
    public GoogleUserInfo getUserInfo(String accessToken) {
        GoogleUserInfo userInfo;
        try {
            userInfo =
                    restClient
                            .get()
                            .uri(properties.google().userInfoUrl())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                            .retrieve()
                            .body(GoogleUserInfo.class);
        } catch (RestClientException e) {
            log.warn("google_userinfo_failure reason={}", e.getMessage());
            throw new ExternalServiceException(
                    ErrorCode.GITHUB_OAUTH_ERROR, "Google profile could not be read", e);
        }
        if (userInfo == null || userInfo.sub() == null || userInfo.sub().isBlank()) {
            throw new BadRequestException(
                    ErrorCode.GITHUB_OAUTH_ERROR, "Google did not return a usable profile");
        }
        return userInfo;
    }

    private String encode(String value) {
        return URLEncoder.encode(value == null ? "" : value, StandardCharsets.UTF_8);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record GoogleTokenResponse(
            @JsonProperty("access_token") String accessToken,
            @JsonProperty("token_type") String tokenType,
            @JsonProperty("expires_in") Integer expiresIn,
            @JsonProperty("scope") String scope,
            @JsonProperty("id_token") String idToken,
            @JsonProperty("error") String error,
            @JsonProperty("error_description") String errorDescription) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record GoogleUserInfo(
            @JsonProperty("sub") String sub,
            @JsonProperty("email") String email,
            @JsonProperty("email_verified") Boolean emailVerified,
            @JsonProperty("name") String name,
            @JsonProperty("picture") String picture) {}
}
