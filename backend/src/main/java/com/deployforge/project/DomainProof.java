package com.deployforge.project;

import java.util.Hashtable;
import javax.naming.Context;
import javax.naming.NamingException;
import javax.naming.directory.InitialDirContext;
import org.springframework.stereotype.Component;

@Component
class DomainProof {
    boolean matches(String name, String expected) {
        Hashtable<String, String> options = new Hashtable<>();
        options.put(Context.INITIAL_CONTEXT_FACTORY, "com.sun.jndi.dns.DnsContextFactory");
        options.put("com.sun.jndi.dns.timeout.initial", "1500");
        options.put("com.sun.jndi.dns.timeout.retries", "1");
        try {
            var dns = new InitialDirContext(options);
            try {
                var records = dns.getAttributes(name + ".", new String[]{"TXT"}).get("TXT");
                if (records == null) return false;
                for (int i = 0; i < records.size(); i++) {
                    Object value = records.get(i);
                    if (expected.equals(value) || ("\"" + expected + "\"").equals(value)) return true;
                }
            } finally {
                dns.close();
            }
        } catch (NamingException unavailable) {
            return false;
        }
        return false;
    }
}
