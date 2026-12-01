import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { custodianAPI } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import toast from 'react-hot-toast'
import { Building2, CheckCircle, XCircle, Plus, Search, Shield } from 'lucide-react'

const EMPTY_FORM = {
  name: '',
  licenseNo: '',
  address: '',
  contact: '',
}

const Custodians = () => {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [formData, setFormData] = useState(EMPTY_FORM)

  const isAdmin = user?.role === 'ADMIN'

  const { data: custodians = [], isLoading } = useQuery(
    ['custodians'],
    () =>
      custodianAPI.getAll({ limit: 50 }).then((res) => {
        const payload = res.data?.data || res.data
        return payload?.custodians || []
      })
  )

  const createMutation = useMutation((data) => custodianAPI.create(data), {
    onSuccess: () => {
      toast.success('Custodian registered successfully')
      queryClient.invalidateQueries(['custodians'])
      setFormData(EMPTY_FORM)
      setShowCreateModal(false)
    },
    onError: (error) => {
      toast.error(error.response?.data?.error || 'Failed to register custodian')
    },
  })

  const statusMutation = useMutation(
    ({ id, isActive }) => custodianAPI.updateStatus(id, isActive),
    {
      onSuccess: () => {
        toast.success('Custodian status updated')
        queryClient.invalidateQueries(['custodians'])
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to update custodian status')
      },
    }
  )

  const filteredCustodians = custodians.filter((custodian) => {
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && custodian.isActive) ||
      (statusFilter === 'inactive' && !custodian.isActive)

    const q = searchQuery.trim().toLowerCase()
    if (!q) return matchesStatus

    return (
      matchesStatus &&
      (custodian.name?.toLowerCase().includes(q) ||
        custodian.licenseNo?.toLowerCase().includes(q) ||
        custodian.address?.toLowerCase().includes(q))
    )
  })

  const handleCreateSubmit = (e) => {
    e.preventDefault()
    createMutation.mutate(formData)
  }

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Custodian Directory</h1>
          <p className="mt-2 text-gray-600">
            Verified warehouses and depositories authorized to hold physical commodities
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn btn-primary inline-flex items-center"
          >
            <Plus className="w-4 h-4 mr-2" />
            Register Custodian
          </button>
        )}
      </div>

      {/* Filters and Search */}
      <div className="bg-white shadow rounded-lg p-4 mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center space-x-2">
          {['all', 'active', 'inactive'].map((filter) => (
            <button
              key={filter}
              onClick={() => setStatusFilter(filter)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium capitalize transition-colors ${
                statusFilter === filter
                  ? 'bg-primary-100 text-primary-700'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, license, or address..."
            className="input-field pl-9 w-full"
          />
        </div>
      </div>

      {/* Custodian List */}
      {isLoading ? (
        <div className="bg-white shadow rounded-lg p-12 text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading custodians...</p>
        </div>
      ) : filteredCustodians.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCustodians.map((custodian) => (
            <div key={custodian.id} className="bg-white shadow rounded-lg p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-primary-50 rounded-lg">
                      <Building2 className="w-5 h-5 text-primary-600" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900">{custodian.name}</h2>
                      <p className="text-xs font-mono text-gray-500">{custodian.licenseNo}</p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      custodian.isActive
                        ? 'bg-green-100 text-green-800'
                        : 'bg-gray-100 text-gray-700'
                    }`}
                  >
                    {custodian.isActive ? (
                      <>
                        <CheckCircle className="w-3 h-3 mr-1" />
                        Active
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3 h-3 mr-1" />
                        Inactive
                      </>
                    )}
                  </span>
                </div>

                <div className="space-y-2 text-sm text-gray-600">
                  <p>
                    <span className="font-medium text-gray-700">Address:</span> {custodian.address}
                  </p>
                  <p>
                    <span className="font-medium text-gray-700">Contact:</span> {custodian.contact}
                  </p>
                </div>
              </div>

              {isAdmin && (
                <div className="mt-6 pt-4 border-t border-gray-100 flex justify-end">
                  <button
                    onClick={() =>
                      statusMutation.mutate({ id: custodian.id, isActive: !custodian.isActive })
                    }
                    disabled={statusMutation.isLoading}
                    className="btn btn-outline text-sm inline-flex items-center"
                  >
                    <Shield className="w-4 h-4 mr-1.5" />
                    {custodian.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white shadow rounded-lg p-12 text-center">
          <Building2 className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">No custodians found</h3>
          <p className="mt-1 text-sm text-gray-500">
            Try adjusting your search or filter criteria.
          </p>
        </div>
      )}

      {/* Create Custodian Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg max-w-md w-full mx-4 p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Register Custodian</h2>
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="input-field w-full"
                  placeholder="Lagos Gold Vault Ltd"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">License Number</label>
                <input
                  type="text"
                  required
                  value={formData.licenseNo}
                  onChange={(e) => setFormData({ ...formData, licenseNo: e.target.value })}
                  className="input-field w-full font-mono"
                  placeholder="LIC-NG-001"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                <input
                  type="text"
                  required
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="input-field w-full"
                  placeholder="12 Marina Road, Lagos"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Contact</label>
                <input
                  type="text"
                  required
                  value={formData.contact}
                  onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
                  className="input-field w-full"
                  placeholder="vault@example.com"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn btn-outline"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isLoading}
                  className="btn btn-primary"
                >
                  {createMutation.isLoading ? 'Registering...' : 'Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Custodians
