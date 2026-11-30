#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, Address,
    Env, Map, String, Symbol,
};

const DATA_KEY: Symbol = symbol_short!("DATA");

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    Unauthorized = 1,
    AlreadyInitialized = 2,
    InvalidInput = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct KycRecord {
    pub verified: bool,
    pub jurisdiction: String,
    pub updated_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ComplianceState {
    pub admin: Address,
    pub kyc_records: Map<Address, KycRecord>,
    pub restricted_jurisdictions: Map<String, bool>,
    pub frozen_nfts: Map<u64, String>,
    pub verified_count: u64,
}

#[contract]
pub struct ComplianceEngine;

#[contractimpl]
impl ComplianceEngine {
    /// Initialize the compliance engine with an admin address
    pub fn init(env: Env, admin: Address) {
        if env.storage().instance().has(&DATA_KEY) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }

        let state = ComplianceState {
            admin,
            kyc_records: Map::new(&env),
            restricted_jurisdictions: Map::new(&env),
            frozen_nfts: Map::new(&env),
            verified_count: 0,
        };

        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Set KYC verification status and jurisdiction for an account
    pub fn set_kyc_status(
        env: Env,
        admin: Address,
        account: Address,
        verified: bool,
        jurisdiction: String,
    ) {
        admin.require_auth();

        if jurisdiction.is_empty() {
            panic_with_error!(&env, Error::InvalidInput);
        }

        let mut state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.admin != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        let was_verified = state
            .kyc_records
            .get(account.clone())
            .map(|r| r.verified)
            .unwrap_or(false);

        if verified && !was_verified {
            state.verified_count += 1;
        } else if !verified && was_verified && state.verified_count > 0 {
            state.verified_count -= 1;
        }

        let record = KycRecord {
            verified,
            jurisdiction,
            updated_at: env.ledger().timestamp(),
        };

        state.kyc_records.set(account, record);
        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Revoke KYC verification for an account
    pub fn revoke_kyc(env: Env, admin: Address, account: Address) {
        admin.require_auth();

        let mut state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.admin != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        if let Some(mut record) = state.kyc_records.get(account.clone()) {
            if record.verified && state.verified_count > 0 {
                state.verified_count -= 1;
            }
            record.verified = false;
            record.updated_at = env.ledger().timestamp();
            state.kyc_records.set(account, record);
            env.storage().instance().set(&DATA_KEY, &state);
        }
    }

    /// Restrict a jurisdiction from transfers
    pub fn restrict_jurisdiction(env: Env, admin: Address, jurisdiction: String) {
        admin.require_auth();

        if jurisdiction.is_empty() {
            panic_with_error!(&env, Error::InvalidInput);
        }

        let mut state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.admin != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        state.restricted_jurisdictions.set(jurisdiction, true);
        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Remove restriction on a jurisdiction
    pub fn unrestrict_jurisdiction(env: Env, admin: Address, jurisdiction: String) {
        admin.require_auth();

        let mut state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.admin != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        state.restricted_jurisdictions.remove(jurisdiction);
        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Freeze an NFT with a reason
    pub fn freeze_nft(env: Env, admin: Address, nft_id: u64, reason: String) {
        admin.require_auth();

        if reason.is_empty() {
            panic_with_error!(&env, Error::InvalidInput);
        }

        let mut state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.admin != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        state.frozen_nfts.set(nft_id, reason);
        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Unfreeze an NFT
    pub fn unfreeze_nft(env: Env, admin: Address, nft_id: u64) {
        admin.require_auth();

        let mut state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.admin != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        state.frozen_nfts.remove(nft_id);
        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Check if an account is KYC verified
    pub fn is_kyc_verified(env: Env, account: Address) -> bool {
        let state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state
            .kyc_records
            .get(account)
            .map(|r| r.verified)
            .unwrap_or(false)
    }

    /// Check if a jurisdiction is restricted
    pub fn is_jurisdiction_restricted(env: Env, jurisdiction: String) -> bool {
        let state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state
            .restricted_jurisdictions
            .get(jurisdiction)
            .unwrap_or(false)
    }

    /// Check if an NFT is frozen
    pub fn is_nft_frozen(env: Env, nft_id: u64) -> bool {
        let state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state.frozen_nfts.contains_key(nft_id)
    }

    /// Check whether a transfer between two accounts for a given NFT is compliant
    pub fn check_transfer_compliance(env: Env, from: Address, to: Address, nft_id: u64) -> bool {
        let state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.frozen_nfts.contains_key(nft_id) {
            return false;
        }

        let from_record = match state.kyc_records.get(from) {
            Some(r) if r.verified => r,
            _ => return false,
        };

        let to_record = match state.kyc_records.get(to) {
            Some(r) if r.verified => r,
            _ => return false,
        };

        if state
            .restricted_jurisdictions
            .get(from_record.jurisdiction)
            .unwrap_or(false)
            || state
                .restricted_jurisdictions
                .get(to_record.jurisdiction)
                .unwrap_or(false)
        {
            return false;
        }

        true
    }

    /// Get compliance engine admin and total verified KYC count
    pub fn get_compliance_info(env: Env) -> (Address, u64) {
        let state: ComplianceState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        (state.admin, state.verified_count)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    fn contract_err(err: Error) -> soroban_sdk::Error {
        soroban_sdk::Error::from_contract_error(err as u32)
    }

    fn setup_engine(env: &Env) -> (ComplianceEngineClient<'_>, Address) {
        let contract_id = env.register(ComplianceEngine, ());
        let client = ComplianceEngineClient::new(env, &contract_id);
        let admin = Address::generate(env);
        client.init(&admin);
        (client, admin)
    }

    #[test]
    fn test_init_and_double_init() {
        let env = Env::default();
        let (client, admin) = setup_engine(&env);

        assert_eq!(client.get_compliance_info(), (admin.clone(), 0));
        assert_eq!(
            client.try_init(&admin),
            Err(Ok(contract_err(Error::AlreadyInitialized)))
        );
    }

    #[test]
    fn test_kyc_set_revoke_and_unauthorized() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_engine(&env);
        let alice = Address::generate(&env);
        let outsider = Address::generate(&env);

        let ng = String::from_str(&env, "NG");
        assert_eq!(
            client.try_set_kyc_status(&outsider, &alice, &true, &ng),
            Err(Ok(contract_err(Error::Unauthorized)))
        );

        client.set_kyc_status(&admin, &alice, &true, &ng);
        assert!(client.is_kyc_verified(&alice));
        assert_eq!(client.get_compliance_info(), (admin.clone(), 1));

        client.revoke_kyc(&admin, &alice);
        assert!(!client.is_kyc_verified(&alice));
        assert_eq!(client.get_compliance_info(), (admin, 0));
    }

    #[test]
    fn test_jurisdiction_and_freeze_compliance() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_engine(&env);
        let alice = Address::generate(&env);
        let bob = Address::generate(&env);

        let ng = String::from_str(&env, "NG");
        let restricted = String::from_str(&env, "XX");

        // Unverified accounts fail compliance
        assert!(!client.check_transfer_compliance(&alice, &bob, &1));

        client.set_kyc_status(&admin, &alice, &true, &ng);
        client.set_kyc_status(&admin, &bob, &true, &restricted);
        assert!(client.check_transfer_compliance(&alice, &bob, &1));

        // Restricting bob's jurisdiction blocks transfer
        client.restrict_jurisdiction(&admin, &restricted);
        assert!(client.is_jurisdiction_restricted(&restricted));
        assert!(!client.check_transfer_compliance(&alice, &bob, &1));

        // Unrestricting restores compliance
        client.unrestrict_jurisdiction(&admin, &restricted);
        assert!(!client.is_jurisdiction_restricted(&restricted));
        assert!(client.check_transfer_compliance(&alice, &bob, &1));

        // Freezing NFT blocks transfer
        client.freeze_nft(&admin, &1, &String::from_str(&env, "Dispute"));
        assert!(client.is_nft_frozen(&1));
        assert!(!client.check_transfer_compliance(&alice, &bob, &1));

        // Unfreezing restores compliance
        client.unfreeze_nft(&admin, &1);
        assert!(!client.is_nft_frozen(&1));
        assert!(client.check_transfer_compliance(&alice, &bob, &1));
    }
}
