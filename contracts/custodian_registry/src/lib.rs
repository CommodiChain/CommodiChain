#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, Address,
    Env, Map, String, Symbol, Vec,
};

// Contract data keys
const DATA_KEY: Symbol = symbol_short!("DATA");

// Error codes
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    Unauthorized = 1,
    AlreadyRegistered = 2,
    NotRegistered = 3,
    InvalidLicense = 4,
    InactiveCustodian = 5,
    AlreadyInitialized = 6,
}

// Custodian structure
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Custodian {
    pub id: u64,
    pub name: String,
    pub address: String,
    pub contact: String,
    pub license_number: String,
    pub is_active: bool,
    pub registered_at: u64,
    pub last_verified: Option<u64>,
    pub verification_count: u64,
}

// Registration parameters
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RegisterParams {
    pub name: String,
    pub address: String,
    pub contact: String,
    pub license_number: String,
}

// Verification parameters
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VerificationParams {
    pub custodian_id: u64,
    pub verified_by: Address,
    pub notes: String,
}

// Contract state
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RegistryState {
    pub owner: Address,
    pub counter: u64,
    pub custodians: Map<u64, Custodian>,
    pub license_to_id: Map<String, u64>,
    pub active_custodians: Vec<u64>,
}

#[contract]
pub struct CustodianRegistry;

#[contractimpl]
impl CustodianRegistry {
    /// Initialize the registry
    pub fn init(env: Env, owner: Address) {
        if env.storage().instance().has(&DATA_KEY) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }

        let state = RegistryState {
            owner,
            counter: 0,
            custodians: Map::new(&env),
            license_to_id: Map::new(&env),
            active_custodians: Vec::new(&env),
        };

        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Register a new custodian
    pub fn register(env: Env, registrar: Address, params: RegisterParams) -> u64 {
        registrar.require_auth();

        let mut state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        // Only contract owner can register custodians
        if state.owner != registrar {
            panic_with_error!(&env, Error::Unauthorized);
        }

        if params.license_number.is_empty() {
            panic_with_error!(&env, Error::InvalidLicense);
        }

        // Validate license number uniqueness
        if state
            .license_to_id
            .contains_key(params.license_number.clone())
        {
            panic_with_error!(&env, Error::AlreadyRegistered);
        }

        // Create new custodian
        let custodian_id = state.counter + 1;
        let custodian = Custodian {
            id: custodian_id,
            name: params.name,
            address: params.address,
            contact: params.contact,
            license_number: params.license_number.clone(),
            is_active: true,
            registered_at: env.ledger().timestamp(),
            last_verified: None,
            verification_count: 0,
        };

        // Store custodian
        state.custodians.set(custodian_id, custodian);
        state
            .license_to_id
            .set(params.license_number, custodian_id);
        state.active_custodians.push_back(custodian_id);
        state.counter = custodian_id;

        env.storage().instance().set(&DATA_KEY, &state);

        custodian_id
    }

    /// Verify a custodian
    pub fn verify(env: Env, verifier: Address, params: VerificationParams) {
        verifier.require_auth();

        let mut state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        // Only contract owner can verify
        if state.owner != verifier {
            panic_with_error!(&env, Error::Unauthorized);
        }

        let mut custodian = state
            .custodians
            .get(params.custodian_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotRegistered));

        if !custodian.is_active {
            panic_with_error!(&env, Error::InactiveCustodian);
        }

        // Update verification info
        custodian.last_verified = Some(env.ledger().timestamp());
        custodian.verification_count += 1;

        state.custodians.set(params.custodian_id, custodian);
        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Deactivate a custodian
    pub fn deactivate(env: Env, admin: Address, custodian_id: u64) {
        admin.require_auth();

        let mut state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.owner != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        let mut custodian = state
            .custodians
            .get(custodian_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotRegistered));

        if !custodian.is_active {
            panic_with_error!(&env, Error::InactiveCustodian);
        }

        custodian.is_active = false;

        // Remove from active list
        if let Some(index) = state.active_custodians.first_index_of(custodian_id) {
            state.active_custodians.remove(index);
        }

        state.custodians.set(custodian_id, custodian);
        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Reactivate a custodian
    pub fn reactivate(env: Env, admin: Address, custodian_id: u64) {
        admin.require_auth();

        let mut state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.owner != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        let mut custodian = state
            .custodians
            .get(custodian_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotRegistered));

        if !custodian.is_active {
            custodian.is_active = true;
            state.active_custodians.push_back(custodian_id);
            state.custodians.set(custodian_id, custodian);
            env.storage().instance().set(&DATA_KEY, &state);
        }
    }

    /// Get custodian by ID
    pub fn get_custodian(env: Env, custodian_id: u64) -> Custodian {
        let state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state
            .custodians
            .get(custodian_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotRegistered))
    }

    /// Get custodian by license number
    pub fn get_custodian_by_license(env: Env, license_number: String) -> Custodian {
        let state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        let custodian_id = state
            .license_to_id
            .get(license_number)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotRegistered));

        state
            .custodians
            .get(custodian_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotRegistered))
    }

    /// Get all active custodians
    pub fn get_active_custodians(env: Env) -> Vec<u64> {
        let state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state.active_custodians
    }

    /// Check if custodian is active and valid
    pub fn is_valid_custodian(env: Env, custodian_id: u64) -> bool {
        let state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if let Some(custodian) = state.custodians.get(custodian_id) {
            custodian.is_active
        } else {
            false
        }
    }

    /// Get total number of registered custodians
    pub fn get_total_custodians(env: Env) -> u64 {
        let state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state.counter
    }

    /// Update custodian information
    pub fn update_custodian(env: Env, admin: Address, custodian_id: u64, params: RegisterParams) {
        admin.require_auth();

        let mut state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.owner != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        if params.license_number.is_empty() {
            panic_with_error!(&env, Error::InvalidLicense);
        }

        let mut custodian = state
            .custodians
            .get(custodian_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotRegistered));

        // Update license mapping if changed
        if custodian.license_number != params.license_number {
            if state
                .license_to_id
                .contains_key(params.license_number.clone())
            {
                panic_with_error!(&env, Error::AlreadyRegistered);
            }
            state.license_to_id.remove(custodian.license_number.clone());
            state
                .license_to_id
                .set(params.license_number.clone(), custodian_id);
        }

        // Update custodian info
        custodian.name = params.name;
        custodian.address = params.address;
        custodian.contact = params.contact;
        custodian.license_number = params.license_number;

        state.custodians.set(custodian_id, custodian);
        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Get registry information
    pub fn get_registry_info(env: Env) -> (Address, u64) {
        let state: RegistryState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        (state.owner, state.counter)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    fn contract_err(err: Error) -> soroban_sdk::Error {
        soroban_sdk::Error::from_contract_error(err as u32)
    }

    fn setup_registry(env: &Env) -> (CustodianRegistryClient<'_>, Address) {
        let contract_id = env.register(CustodianRegistry, ());
        let client = CustodianRegistryClient::new(env, &contract_id);
        let admin = Address::generate(env);
        client.init(&admin);
        (client, admin)
    }

    fn sample_register_params(env: &Env, license: &str) -> RegisterParams {
        RegisterParams {
            name: String::from_str(env, "Lagos Vault Ltd"),
            address: String::from_str(env, "12 Marina Rd, Lagos"),
            contact: String::from_str(env, "+234-800-000-0000"),
            license_number: String::from_str(env, license),
        }
    }

    #[test]
    fn test_init_and_register() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_registry(&env);

        assert_eq!(client.get_registry_info(), (admin.clone(), 0));
        assert_eq!(client.get_total_custodians(), 0);

        let id = client.register(&admin, &sample_register_params(&env, "LIC-001"));
        assert_eq!(id, 1);
        assert_eq!(client.get_total_custodians(), 1);
        assert!(client.is_valid_custodian(&1));
        assert_eq!(client.get_active_custodians().len(), 1);

        let by_id = client.get_custodian(&1);
        let by_lic = client.get_custodian_by_license(&String::from_str(&env, "LIC-001"));
        assert_eq!(by_id, by_lic);
        assert_eq!(by_id.name, String::from_str(&env, "Lagos Vault Ltd"));
    }

    #[test]
    fn test_duplicate_license_and_unauthorized_register() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_registry(&env);
        let outsider = Address::generate(&env);

        let unauth = client.try_register(&outsider, &sample_register_params(&env, "LIC-001"));
        assert_eq!(unauth, Err(Ok(contract_err(Error::Unauthorized))));

        client.register(&admin, &sample_register_params(&env, "LIC-001"));
        let dup = client.try_register(&admin, &sample_register_params(&env, "LIC-001"));
        assert_eq!(dup, Err(Ok(contract_err(Error::AlreadyRegistered))));
    }

    #[test]
    fn test_verify_deactivate_reactivate() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_registry(&env);

        let id = client.register(&admin, &sample_register_params(&env, "LIC-002"));

        client.verify(
            &admin,
            &VerificationParams {
                custodian_id: id,
                verified_by: admin.clone(),
                notes: String::from_str(&env, "Annual audit passed"),
            },
        );
        let c = client.get_custodian(&id);
        assert_eq!(c.verification_count, 1);
        assert!(c.last_verified.is_some());

        // Deactivate
        client.deactivate(&admin, &id);
        assert!(!client.is_valid_custodian(&id));
        assert_eq!(client.get_active_custodians().len(), 0);

        // Deactivating again fails
        assert_eq!(
            client.try_deactivate(&admin, &id),
            Err(Ok(contract_err(Error::InactiveCustodian)))
        );

        // Reactivate
        client.reactivate(&admin, &id);
        assert!(client.is_valid_custodian(&id));
        assert_eq!(client.get_active_custodians().len(), 1);
    }

    #[test]
    fn test_update_custodian() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_registry(&env);

        let id1 = client.register(&admin, &sample_register_params(&env, "LIC-A"));
        client.register(&admin, &sample_register_params(&env, "LIC-B"));

        // Cannot update license to an existing one
        let conflict = client.try_update_custodian(
            &admin,
            &id1,
            &sample_register_params(&env, "LIC-B"),
        );
        assert_eq!(conflict, Err(Ok(contract_err(Error::AlreadyRegistered))));

        // Valid update
        client.update_custodian(&admin, &id1, &sample_register_params(&env, "LIC-A2"));
        let updated = client.get_custodian_by_license(&String::from_str(&env, "LIC-A2"));
        assert_eq!(updated.id, id1);
    }
}
