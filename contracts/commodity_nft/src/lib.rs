#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, vec,
    Address, Env, IntoVal, Map, String, Symbol, Vec,
};

// Contract data keys
const DATA_KEY: Symbol = symbol_short!("DATA");

// Error codes
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    Unauthorized = 1,
    AlreadyMinted = 2,
    InvalidMetadata = 3,
    NotNFTOwner = 4,
    NFTAlreadyBurned = 5,
    InvalidTransfer = 6,
    AlreadyInitialized = 7,
    ComplianceCheckFailed = 8,
}

// Commodity NFT structure
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CommodityNFT {
    pub id: u64,
    pub owner: Address,
    pub metadata_hash: String,
    pub commodity_type: String,
    pub weight: String,
    pub purity: String,
    pub origin: String,
    pub production_date: u64,
    pub custodian: Address,
    pub inspector: String,
    pub inspection_date: u64,
    pub is_burned: bool,
    pub minted_at: u64,
    pub transferred_at: Option<u64>,
    pub burned_at: Option<u64>,
}

// Minting parameters
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MintParams {
    pub commodity_type: String,
    pub weight: String,
    pub purity: String,
    pub origin: String,
    pub production_date: u64,
    pub custodian: Address,
    pub inspector: String,
    pub inspection_date: u64,
    pub metadata_hash: String,
}

// Contract state
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ContractState {
    pub owner: Address,
    pub nft_counter: u64,
    pub nfts: Map<u64, CommodityNFT>,
    pub owner_nfts: Map<Address, Vec<u64>>,
    pub compliance_engine: Option<Address>,
}

#[contract]
pub struct CommodityNFTContract;

#[contractimpl]
impl CommodityNFTContract {
    /// Initialize the contract
    pub fn init(env: Env, owner: Address) {
        if env.storage().instance().has(&DATA_KEY) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }

        let state = ContractState {
            owner,
            nft_counter: 0,
            nfts: Map::new(&env),
            owner_nfts: Map::new(&env),
            compliance_engine: None,
        };

        env.storage().instance().set(&DATA_KEY, &state);
    }

    /// Configure or clear the ComplianceEngine contract address (admin only)
    #[allow(deprecated)]
    pub fn set_compliance_engine(env: Env, admin: Address, engine: Option<Address>) {
        admin.require_auth();

        let mut state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        if state.owner != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        state.compliance_engine = engine.clone();
        env.storage().instance().set(&DATA_KEY, &state);
        env.events()
            .publish((symbol_short!("comp_eng"), admin), engine);
    }

    /// Get the configured ComplianceEngine contract address, if any
    pub fn get_compliance_engine(env: Env) -> Option<Address> {
        let state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));
        state.compliance_engine
    }

    /// Get contract owner
    pub fn get_owner(env: Env) -> Address {
        let state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));
        state.owner
    }

    /// Mint a new commodity NFT
    #[allow(deprecated)]
    pub fn mint(env: Env, minter: Address, params: MintParams) -> u64 {
        minter.require_auth();

        let mut state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        // Validate metadata
        if params.metadata_hash.is_empty() || params.commodity_type.is_empty() {
            panic_with_error!(&env, Error::InvalidMetadata);
        }

        // Create new NFT
        let nft_id = state.nft_counter + 1;
        let nft = CommodityNFT {
            id: nft_id,
            owner: minter.clone(),
            metadata_hash: params.metadata_hash,
            commodity_type: params.commodity_type,
            weight: params.weight,
            purity: params.purity,
            origin: params.origin,
            production_date: params.production_date,
            custodian: params.custodian,
            inspector: params.inspector,
            inspection_date: params.inspection_date,
            is_burned: false,
            minted_at: env.ledger().timestamp(),
            transferred_at: None,
            burned_at: None,
        };

        // Store NFT
        state.nfts.set(nft_id, nft);

        // Update owner's NFT list
        let mut owner_nfts = state
            .owner_nfts
            .get(minter.clone())
            .unwrap_or_else(|| Vec::new(&env));
        owner_nfts.push_back(nft_id);
        state.owner_nfts.set(minter.clone(), owner_nfts);

        // Update counter
        state.nft_counter = nft_id;
        env.storage().instance().set(&DATA_KEY, &state);
        env.events().publish((symbol_short!("mint"), minter), nft_id);

        nft_id
    }

    /// Transfer NFT ownership
    #[allow(deprecated)]
    pub fn transfer(env: Env, from: Address, to: Address, nft_id: u64) {
        from.require_auth();

        if from == to {
            panic_with_error!(&env, Error::InvalidTransfer);
        }

        let mut state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        let mut nft = state
            .nfts
            .get(nft_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotNFTOwner));

        // Verify ownership
        if nft.owner != from {
            panic_with_error!(&env, Error::NotNFTOwner);
        }

        // Check if NFT is burned
        if nft.is_burned {
            panic_with_error!(&env, Error::NFTAlreadyBurned);
        }

        // Enforce ComplianceEngine check when configured
        if let Some(ref engine) = state.compliance_engine {
            let compliant: bool = env.invoke_contract(
                engine,
                &Symbol::new(&env, "check_transfer_compliance"),
                vec![
                    &env,
                    from.clone().into_val(&env),
                    to.clone().into_val(&env),
                    nft_id.into_val(&env),
                ],
            );
            if !compliant {
                panic_with_error!(&env, Error::ComplianceCheckFailed);
            }
        }

        // Remove from old owner's list
        let mut old_owner_nfts = state
            .owner_nfts
            .get(from.clone())
            .unwrap_or_else(|| Vec::new(&env));
        if let Some(index) = old_owner_nfts.first_index_of(nft_id) {
            old_owner_nfts.remove(index);
        }
        state.owner_nfts.set(from.clone(), old_owner_nfts);

        // Add to new owner's list
        let mut new_owner_nfts = state
            .owner_nfts
            .get(to.clone())
            .unwrap_or_else(|| Vec::new(&env));
        new_owner_nfts.push_back(nft_id);
        state.owner_nfts.set(to.clone(), new_owner_nfts);

        // Update NFT ownership
        nft.owner = to.clone();
        nft.transferred_at = Some(env.ledger().timestamp());

        state.nfts.set(nft_id, nft);
        env.storage().instance().set(&DATA_KEY, &state);
        env.events()
            .publish((symbol_short!("transfer"), from, to), nft_id);
    }

    /// Burn/redeem NFT
    #[allow(deprecated)]
    pub fn burn(env: Env, owner: Address, nft_id: u64) {
        owner.require_auth();

        let mut state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        let mut nft = state
            .nfts
            .get(nft_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotNFTOwner));

        // Verify ownership
        if nft.owner != owner {
            panic_with_error!(&env, Error::NotNFTOwner);
        }

        // Check if already burned
        if nft.is_burned {
            panic_with_error!(&env, Error::NFTAlreadyBurned);
        }

        // Remove from owner's active NFT list
        let mut owner_nfts = state
            .owner_nfts
            .get(owner.clone())
            .unwrap_or_else(|| Vec::new(&env));
        if let Some(index) = owner_nfts.first_index_of(nft_id) {
            owner_nfts.remove(index);
        }
        state.owner_nfts.set(owner.clone(), owner_nfts);

        // Mark as burned
        nft.is_burned = true;
        nft.burned_at = Some(env.ledger().timestamp());

        state.nfts.set(nft_id, nft);
        env.storage().instance().set(&DATA_KEY, &state);
        env.events().publish((symbol_short!("burn"), owner), nft_id);
    }

    /// Get NFT by ID
    pub fn get_nft(env: Env, nft_id: u64) -> CommodityNFT {
        let state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state
            .nfts
            .get(nft_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotNFTOwner))
    }

    /// Get all NFTs owned by an address
    pub fn get_owner_nfts(env: Env, owner: Address) -> Vec<u64> {
        let state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state
            .owner_nfts
            .get(owner)
            .unwrap_or_else(|| Vec::new(&env))
    }

    /// Get NFT metadata
    pub fn get_nft_metadata(env: Env, nft_id: u64) -> String {
        let nft = Self::get_nft(env, nft_id);
        nft.metadata_hash
    }

    /// Check if NFT exists
    pub fn nft_exists(env: Env, nft_id: u64) -> bool {
        let state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state.nfts.contains_key(nft_id)
    }

    /// Get total NFTs minted
    pub fn get_total_supply(env: Env) -> u64 {
        let state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        state.nft_counter
    }

    /// Update NFT metadata (only by contract owner)
    #[allow(deprecated)]
    pub fn update_metadata(env: Env, admin: Address, nft_id: u64, new_metadata: String) {
        admin.require_auth();

        if new_metadata.is_empty() {
            panic_with_error!(&env, Error::InvalidMetadata);
        }

        let mut state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        // Only contract owner can update metadata
        if state.owner != admin {
            panic_with_error!(&env, Error::Unauthorized);
        }

        let mut nft = state
            .nfts
            .get(nft_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotNFTOwner));

        nft.metadata_hash = new_metadata;
        state.nfts.set(nft_id, nft);
        env.storage().instance().set(&DATA_KEY, &state);
        env.events()
            .publish((symbol_short!("meta_upd"), admin), nft_id);
    }

    /// Get contract info
    pub fn get_contract_info(env: Env) -> (Address, u64) {
        let state: ContractState = env
            .storage()
            .instance()
            .get(&DATA_KEY)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Unauthorized));

        (state.owner, state.nft_counter)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    fn contract_err(err: Error) -> soroban_sdk::Error {
        soroban_sdk::Error::from_contract_error(err as u32)
    }

    fn setup_contract(env: &Env) -> (CommodityNFTContractClient<'_>, Address) {
        let contract_id = env.register(CommodityNFTContract, ());
        let client = CommodityNFTContractClient::new(env, &contract_id);
        let admin = Address::generate(env);
        client.init(&admin);
        (client, admin)
    }

    fn sample_mint_params(env: &Env, custodian: Address) -> MintParams {
        MintParams {
            commodity_type: String::from_str(env, "Gold"),
            weight: String::from_str(env, "10kg"),
            purity: String::from_str(env, "99.9%"),
            origin: String::from_str(env, "Nigeria"),
            production_date: 1700000000,
            custodian,
            inspector: String::from_str(env, "SGS"),
            inspection_date: 1700003600,
            metadata_hash: String::from_str(env, "QmTestHash123"),
        }
    }

    #[test]
    fn test_init_and_queries() {
        let env = Env::default();
        let (client, admin) = setup_contract(&env);

        assert_eq!(client.get_owner(), admin);
        assert_eq!(client.get_total_supply(), 0);
        assert_eq!(client.get_contract_info(), (admin, 0));
        assert!(!client.nft_exists(&1));
    }

    #[test]
    fn test_double_init_fails() {
        let env = Env::default();
        let (client, admin) = setup_contract(&env);
        let res = client.try_init(&admin);
        assert_eq!(res, Err(Ok(contract_err(Error::AlreadyInitialized))));
    }

    #[test]
    fn test_mint_and_read() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_contract(&env);
        let minter = Address::generate(&env);
        let custodian = Address::generate(&env);

        let params = sample_mint_params(&env, custodian.clone());
        let nft_id = client.mint(&minter, &params);

        assert_eq!(nft_id, 1);
        assert!(client.nft_exists(&1));
        assert_eq!(client.get_total_supply(), 1);
        assert_eq!(client.get_contract_info(), (admin, 1));
        assert_eq!(
            client.get_nft_metadata(&1),
            String::from_str(&env, "QmTestHash123")
        );

        let nft = client.get_nft(&1);
        assert_eq!(nft.owner, minter);
        assert_eq!(nft.custodian, custodian);
        assert!(!nft.is_burned);

        let owned = client.get_owner_nfts(&minter);
        assert_eq!(owned.len(), 1);
        assert_eq!(owned.get(0), Some(1));
    }

    #[test]
    fn test_mint_invalid_metadata_fails() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, _) = setup_contract(&env);
        let minter = Address::generate(&env);
        let custodian = Address::generate(&env);

        let mut params = sample_mint_params(&env, custodian);
        params.metadata_hash = String::from_str(&env, "");

        let res = client.try_mint(&minter, &params);
        assert_eq!(res, Err(Ok(contract_err(Error::InvalidMetadata))));
    }

    #[test]
    fn test_transfer_and_unauthorized_transfer() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, _) = setup_contract(&env);
        let alice = Address::generate(&env);
        let bob = Address::generate(&env);
        let custodian = Address::generate(&env);

        let nft_id = client.mint(&alice, &sample_mint_params(&env, custodian));

        // Unauthorized transfer from bob (who doesn't own it)
        let unauth_res = client.try_transfer(&bob, &alice, &nft_id);
        assert_eq!(unauth_res, Err(Ok(contract_err(Error::NotNFTOwner))));

        // Self-transfer fails
        let self_res = client.try_transfer(&alice, &alice, &nft_id);
        assert_eq!(self_res, Err(Ok(contract_err(Error::InvalidTransfer))));

        // Valid transfer from alice to bob
        client.transfer(&alice, &bob, &nft_id);
        let nft = client.get_nft(&nft_id);
        assert_eq!(nft.owner, bob);
        assert_eq!(client.get_owner_nfts(&alice).len(), 0);
        assert_eq!(client.get_owner_nfts(&bob).len(), 1);
    }

    #[test]
    fn test_burn_and_post_burn_restrictions() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, _) = setup_contract(&env);
        let alice = Address::generate(&env);
        let bob = Address::generate(&env);
        let custodian = Address::generate(&env);

        let nft_id = client.mint(&alice, &sample_mint_params(&env, custodian));
        client.burn(&alice, &nft_id);

        let nft = client.get_nft(&nft_id);
        assert!(nft.is_burned);
        assert_eq!(client.get_owner_nfts(&alice).len(), 0);

        // Burning again fails
        let burn_again = client.try_burn(&alice, &nft_id);
        assert_eq!(burn_again, Err(Ok(contract_err(Error::NFTAlreadyBurned))));

        // Transferring burned NFT fails
        let transfer_burned = client.try_transfer(&alice, &bob, &nft_id);
        assert_eq!(
            transfer_burned,
            Err(Ok(contract_err(Error::NFTAlreadyBurned)))
        );
    }

    #[test]
    fn test_update_metadata() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_contract(&env);
        let alice = Address::generate(&env);
        let custodian = Address::generate(&env);

        let nft_id = client.mint(&alice, &sample_mint_params(&env, custodian));

        // Non-admin cannot update
        let unauth = client.try_update_metadata(&alice, &nft_id, &String::from_str(&env, "QmNew"));
        assert_eq!(unauth, Err(Ok(contract_err(Error::Unauthorized))));

        // Admin can update
        let new_hash = String::from_str(&env, "QmUpdatedHash456");
        client.update_metadata(&admin, &nft_id, &new_hash);
        assert_eq!(client.get_nft_metadata(&nft_id), new_hash);
    }

    #[test]
    fn test_set_compliance_engine_and_unauthorized() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_contract(&env);
        let outsider = Address::generate(&env);
        let engine_addr = Address::generate(&env);

        assert_eq!(client.get_compliance_engine(), None);

        let unauth = client.try_set_compliance_engine(&outsider, &Some(engine_addr.clone()));
        assert_eq!(unauth, Err(Ok(contract_err(Error::Unauthorized))));

        client.set_compliance_engine(&admin, &Some(engine_addr.clone()));
        assert_eq!(client.get_compliance_engine(), Some(engine_addr));

        client.set_compliance_engine(&admin, &None);
        assert_eq!(client.get_compliance_engine(), None);
    }

    #[test]
    fn test_transfer_with_compliance_engine() {
        let env = Env::default();
        env.mock_all_auths();
        let (client, admin) = setup_contract(&env);

        let engine_id = env.register(compliance_engine::ComplianceEngine, ());
        let engine_client = compliance_engine::ComplianceEngineClient::new(&env, &engine_id);
        engine_client.init(&admin);

        client.set_compliance_engine(&admin, &Some(engine_id));

        let alice = Address::generate(&env);
        let bob = Address::generate(&env);
        let custodian = Address::generate(&env);
        let nft_id = client.mint(&alice, &sample_mint_params(&env, custodian));

        // Unverified accounts fail compliance check
        let unverified_res = client.try_transfer(&alice, &bob, &nft_id);
        assert_eq!(
            unverified_res,
            Err(Ok(contract_err(Error::ComplianceCheckFailed)))
        );

        // Verify both accounts
        let ng = String::from_str(&env, "NG");
        let gh = String::from_str(&env, "GH");
        engine_client.set_kyc_status(&admin, &alice, &true, &ng);
        engine_client.set_kyc_status(&admin, &bob, &true, &gh);

        client.transfer(&alice, &bob, &nft_id);
        assert_eq!(client.get_nft(&nft_id).owner, bob);

        // Frozen NFT blocks transfer
        engine_client.freeze_nft(&admin, &nft_id, &String::from_str(&env, "Audit hold"));
        let frozen_res = client.try_transfer(&bob, &alice, &nft_id);
        assert_eq!(
            frozen_res,
            Err(Ok(contract_err(Error::ComplianceCheckFailed)))
        );

        // Unfreezing restores transferability
        engine_client.unfreeze_nft(&admin, &nft_id);
        client.transfer(&bob, &alice, &nft_id);
        assert_eq!(client.get_nft(&nft_id).owner, alice);

        // Restricting jurisdiction blocks transfer
        engine_client.restrict_jurisdiction(&admin, &ng);
        let restricted_res = client.try_transfer(&alice, &bob, &nft_id);
        assert_eq!(
            restricted_res,
            Err(Ok(contract_err(Error::ComplianceCheckFailed)))
        );

        // Clearing compliance engine allows transfer again
        client.set_compliance_engine(&admin, &None);
        client.transfer(&alice, &bob, &nft_id);
        assert_eq!(client.get_nft(&nft_id).owner, bob);
    }
}
