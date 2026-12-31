package com.deployforge.certificate;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Date;
import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.asn1.x509.GeneralName;
import org.bouncycastle.asn1.x509.GeneralNames;
import org.bouncycastle.cert.X509v3CertificateBuilder;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cert.jcajce.JcaX509ExtensionUtils;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.openssl.jcajce.JcaPEMWriter;
import org.bouncycastle.operator.ContentSigner;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;

/**
 * Generates self-signed X.509 certificates for custom domains. Certificates include the domain and
 * its wildcard subdomain (*.domain) in the Subject Alternative Names.
 */
public class SelfSignedCertificateGenerator {

    private static final int KEY_SIZE = 2048;
    private static final long CERTIFICATE_VALIDITY_DAYS = 365;
    private static final String SIGNATURE_ALGORITHM = "SHA256WithRSA";

    /**
     * Generates a self-signed wildcard certificate for the given domain.
     *
     * @param domain The domain name (e.g., "example.com")
     * @return A certificate-key pair in PEM format
     */
    public static CertificateKeyPair generateWildcardCertificate(String domain) {
        try {
            // Generate RSA key pair
            KeyPairGenerator keyGen = KeyPairGenerator.getInstance("RSA");
            keyGen.initialize(KEY_SIZE, new SecureRandom());
            KeyPair keyPair = keyGen.generateKeyPair();

            // Create certificate
            X509Certificate cert = createSelfSignedCertificate(keyPair, domain);

            // Convert to PEM format
            String certPem = toPemCertificate(cert);
            String keyPem = toPemPrivateKey(keyPair.getPrivate());

            return new CertificateKeyPair(certPem, keyPem);
        } catch (Exception e) {
            throw new CertificateGenerationException("Failed to generate certificate for domain: " + domain, e);
        }
    }

    private static X509Certificate createSelfSignedCertificate(KeyPair keyPair, String domain)
            throws Exception {
        PrivateKey privateKey = keyPair.getPrivate();
        PublicKey publicKey = keyPair.getPublic();

        // Subject: CN=*.domain, O=DeployForge, C=US
        X500Name subject = new X500Name("CN=*." + domain + ",O=DeployForge,C=US");

        // Serial number (random, positive)
        BigInteger serialNumber = new BigInteger(64, new SecureRandom());

        // Validity period
        long now = System.currentTimeMillis();
        Date notBefore = new Date(now);
        Date notAfter = new Date(now + (CERTIFICATE_VALIDITY_DAYS * 24 * 60 * 60 * 1000));

        // Build the certificate
        X509v3CertificateBuilder certBuilder =
                new JcaX509v3CertificateBuilder(
                        subject, // issuer (self-signed)
                        serialNumber,
                        notBefore,
                        notAfter,
                        subject, // subject
                        publicKey);

        // Add Subject Alternative Names (SAN): *.domain and domain
        GeneralNames generalNames = new GeneralNames(
                new GeneralName[] {
                    new GeneralName(GeneralName.dNSName, "*." + domain),
                    new GeneralName(GeneralName.dNSName, domain)
                });
        certBuilder.addExtension(
                org.bouncycastle.asn1.x509.Extension.subjectAlternativeName, false, generalNames);

        // Sign the certificate
        ContentSigner signer =
                new JcaContentSignerBuilder(SIGNATURE_ALGORITHM).build(privateKey);
        X509Certificate cert =
                new JcaX509CertificateConverter().getCertificate(certBuilder.build(signer));

        return cert;
    }

    private static String toPemCertificate(X509Certificate cert) throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (OutputStreamWriter writer = new OutputStreamWriter(baos);
                JcaPEMWriter pemWriter = new JcaPEMWriter(writer)) {
            pemWriter.writeObject(cert);
            pemWriter.flush();
        }
        return baos.toString();
    }

    private static String toPemPrivateKey(PrivateKey privateKey) throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (OutputStreamWriter writer = new OutputStreamWriter(baos);
                JcaPEMWriter pemWriter = new JcaPEMWriter(writer)) {
            pemWriter.writeObject(privateKey);
            pemWriter.flush();
        }
        return baos.toString();
    }

    public record CertificateKeyPair(String certificatePem, String privateKeyPem) {}

    public static class CertificateGenerationException extends RuntimeException {
        public CertificateGenerationException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
