//! Object access control lists: who owns an object and who else may use it.

use aws_sdk_s3::types as sdk;

use crate::error::{Error, Result};

const ALL_USERS: &str = "http://acs.amazonaws.com/groups/global/AllUsers";
const AUTHENTICATED_USERS: &str = "http://acs.amazonaws.com/groups/global/AuthenticatedUsers";
/// S3 allows this many grants in one ACL.
pub const MAX_GRANTS: usize = 100;

/// Who a grant applies to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Grantee {
    /// Anyone, signed in or not.
    Everyone,
    /// Anyone with an account at the provider.
    AuthenticatedUsers,
    /// An account, by its canonical ID.
    Account(String),
    /// An account, by its email address.
    Email(String),
    /// Any other predefined group, by URI.
    Group(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Permission {
    Read,
    /// Only meaningful on buckets; objects may still carry it.
    Write,
    ReadAcl,
    WriteAcl,
    FullControl,
}

impl Permission {
    /// The permissions that mean something on an object.
    pub const OBJECT: [Self; 4] = [Self::Read, Self::ReadAcl, Self::WriteAcl, Self::FullControl];
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Grant {
    pub grantee: Grantee,
    pub permission: Permission,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Owner {
    pub id: String,
    pub name: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Acl {
    /// Providers want the owner back when the grants are replaced.
    pub owner: Option<Owner>,
    pub grants: Vec<Grant>,
}

impl Acl {
    /// Whether only the owner has access, as on a newly written object.
    pub fn is_private(&self) -> bool {
        let owner = self.owner.as_ref().map(|o| o.id.as_str());
        self.grants.iter().all(|g| matches!(&g.grantee, Grantee::Account(id) if Some(id.as_str()) == owner))
    }

    pub(crate) fn from_sdk(owner: Option<&sdk::Owner>, grants: &[sdk::Grant]) -> Result<Self> {
        let unreadable = || Error::invalid("The provider returned permissions Bucky can't read");
        let owner =
            owner.and_then(|o| Some(Owner { id: o.id()?.to_owned(), name: o.display_name().map(str::to_owned) }));
        let grants = grants
            .iter()
            .map(|grant| {
                let grantee = grant.grantee().ok_or_else(unreadable)?;
                // Told apart by the field that is set: some providers leave the type out.
                let grantee = match (grantee.uri(), grantee.id(), grantee.email_address()) {
                    (Some(ALL_USERS), ..) => Grantee::Everyone,
                    (Some(AUTHENTICATED_USERS), ..) => Grantee::AuthenticatedUsers,
                    (Some(uri), ..) => Grantee::Group(uri.to_owned()),
                    (None, Some(id), _) => Grantee::Account(id.to_owned()),
                    (None, None, Some(email)) => Grantee::Email(email.to_owned()),
                    (None, None, None) => return Err(unreadable()),
                };
                let permission = match grant.permission().ok_or_else(unreadable)? {
                    sdk::Permission::Read => Permission::Read,
                    sdk::Permission::Write => Permission::Write,
                    sdk::Permission::ReadAcp => Permission::ReadAcl,
                    sdk::Permission::WriteAcp => Permission::WriteAcl,
                    sdk::Permission::FullControl => Permission::FullControl,
                    _ => return Err(unreadable()),
                };
                Ok(Grant { grantee, permission })
            })
            .collect::<Result<_>>()?;
        Ok(Self { owner, grants })
    }

    pub(crate) fn to_sdk(&self) -> Result<sdk::AccessControlPolicy> {
        let grants = self
            .grants
            .iter()
            .map(|grant| {
                let grantee = sdk::Grantee::builder();
                let grantee = match &grant.grantee {
                    Grantee::Everyone => grantee.r#type(sdk::Type::Group).uri(ALL_USERS),
                    Grantee::AuthenticatedUsers => grantee.r#type(sdk::Type::Group).uri(AUTHENTICATED_USERS),
                    Grantee::Group(uri) => grantee.r#type(sdk::Type::Group).uri(uri),
                    Grantee::Account(id) => grantee.r#type(sdk::Type::CanonicalUser).id(id),
                    Grantee::Email(email) => grantee.r#type(sdk::Type::AmazonCustomerByEmail).email_address(email),
                };
                let permission = match grant.permission {
                    Permission::Read => sdk::Permission::Read,
                    Permission::Write => sdk::Permission::Write,
                    Permission::ReadAcl => sdk::Permission::ReadAcp,
                    Permission::WriteAcl => sdk::Permission::WriteAcp,
                    Permission::FullControl => sdk::Permission::FullControl,
                };
                let grantee = grantee.build().map_err(|e| Error::invalid(e.to_string()))?;
                Ok(sdk::Grant::builder().grantee(grantee).permission(permission).build())
            })
            .collect::<Result<Vec<_>>>()?;
        let owner =
            self.owner.as_ref().map(|o| sdk::Owner::builder().id(&o.id).set_display_name(o.name.clone()).build());
        Ok(sdk::AccessControlPolicy::builder().set_grants(Some(grants)).set_owner(owner).build())
    }
}

/// Check grants before sending them.
pub fn validate_grants(grants: &[Grant]) -> Result<(), String> {
    if grants.len() > MAX_GRANTS {
        return Err(format!("An object can have at most {MAX_GRANTS} grants"));
    }
    for (ix, grant) in grants.iter().enumerate() {
        match &grant.grantee {
            Grantee::Account(id) if id.is_empty() => return Err("Enter the account ID for every account grant".into()),
            Grantee::Email(email) if !email.contains('@') => {
                return Err("Enter the email address for every email grant".into());
            }
            Grantee::Group(uri) if uri.is_empty() => return Err("Enter the URI for every group grant".into()),
            _ => {}
        }
        if grants[..ix].contains(grant) {
            return Err("The same grant is listed twice".into());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn grant(grantee: Grantee, permission: Permission) -> Grant {
        Grant { grantee, permission }
    }

    #[test]
    fn survives_the_trip_through_the_sdk() {
        let acl = Acl {
            owner: Some(Owner { id: "abc".into(), name: Some("cyph".into()) }),
            grants: vec![
                grant(Grantee::Account("abc".into()), Permission::FullControl),
                grant(Grantee::Everyone, Permission::Read),
                grant(Grantee::AuthenticatedUsers, Permission::ReadAcl),
                grant(Grantee::Email("a@example.com".into()), Permission::WriteAcl),
                grant(Grantee::Group("http://acs.amazonaws.com/groups/s3/LogDelivery".into()), Permission::Write),
            ],
        };
        let policy = acl.to_sdk().unwrap();
        assert_eq!(Acl::from_sdk(policy.owner(), policy.grants()).unwrap(), acl);
    }

    #[test]
    fn private_means_only_the_owner() {
        let owner = Some(Owner { id: "abc".into(), name: None });
        let own = grant(Grantee::Account("abc".into()), Permission::FullControl);
        assert!(Acl { owner: owner.clone(), grants: vec![own.clone()] }.is_private());
        assert!(!Acl { owner, grants: vec![own.clone(), grant(Grantee::Everyone, Permission::Read)] }.is_private());
        assert!(!Acl { owner: None, grants: vec![own] }.is_private());
    }

    #[test]
    fn rejects_incomplete_and_repeated_grants() {
        assert!(validate_grants(&[grant(Grantee::Everyone, Permission::Read)]).is_ok());
        assert!(validate_grants(&[grant(Grantee::Account(String::new()), Permission::Read)]).is_err());
        assert!(validate_grants(&[grant(Grantee::Email("nobody".into()), Permission::Read)]).is_err());
        assert!(validate_grants(&vec![grant(Grantee::Everyone, Permission::Read); 2]).is_err());
    }
}
