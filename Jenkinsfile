pipeline {
  agent {
    label 'linux && buildkit && nodejs'
  }

  options {
    skipDefaultCheckout()
    timestamps()
    disableConcurrentBuilds()

    buildDiscarder(logRotator(
      numToKeepStr: '10',
      artifactNumToKeepStr: '3'
    ))
  }

  parameters {
    string(
      name: 'REGISTRY_OVERRIDE',
      defaultValue: 'ghcr.io',
      description: 'Optional docker registry override')
    string(
      name: 'IMAGE_NAME_OVERRIDE',
      defaultValue: '',
      description: 'Optional fully qualified container image name override')
  }

  stages {
    stage('Resolve Config') {
      steps {
        script {
          env.REGISTRY = params.REGISTRY_OVERRIDE?.trim() ?:
            env.REGISTRY?.trim() ?: 'ghcr.io'            
          env.IMAGE_NAME = params.IMAGE_NAME_OVERRIDE?.trim() ?:
            env.IMAGE_NAME?.trim() ?: ''
          
          env.PUBLISH_IMAGE = (
            env.BRANCH_NAME == 'master' && 
            !env.CHANGE_ID &&
            env.IMAGE_NAME
          ) ? 'true' : 'false'

          echo "Registry: ${env.REGISTRY}"
          echo "Image Name: ${env.IMAGE_NAME}"
          echo "Publish Image: ${env.PUBLISH_IMAGE}"
        }
      }
    }
    stage('Checkout') {
      steps {
        checkout scm
      }
    }
    stage('Build Context') {
      steps {
        sh '''
          echo "Branch: ${BRANCH_NAME:-}"
          echo "Commit: ${GIT_COMMIT:-}"
          echo "PR ID: ${CHANGE_ID:-}"
          echo "PR Source: ${CHANGE_BRANCH:-}"
          echo "PR Target: ${CHANGE_TARGET:-}"
          echo "Build Number: ${BUILD_NUMBER}"
          echo "Job Name: ${JOB_NAME}"
          echo "Workspace: ${WORKSPACE}"
        '''
      }
    }
    stage('Install') {
      steps {
        sh 'npm ci'
      }
    }
    stage('Quality Gates') {
      parallel {
        stage('NPM Audit') {
          steps {
            sh 'npm audit --omit=dev --audit-level=moderate'
          }
        }
        stage('Test') {
          steps {
            sh 'rm -rf reports'
            sh 'npm run test:ci'
          }

          post {
            always {
              junit 'reports/junit.xml'
            }
          }
        }        
      }
    }
    stage('Build') {
      steps {
        sh 'npm run build'
      }
    }
    stage("Containerize") {
      when {
        environment name: 'PUBLISH_IMAGE', value: 'false'
      }
      steps {
        sh '''
          rm -f image.tar

          buildctl build \
            --frontend dockerfile.v0 \
            --local context=. \
            --local dockerfile=. \
            --output type=oci,dest=image.tar
        '''
      
        archiveArtifacts artifacts: 'image.tar'
      }
    }
    stage('Containerize and Publish Image') {
      when {
        environment name: 'PUBLISH_IMAGE', value: 'true'
      }
      steps {
        withCredentials([usernamePassword(
          credentialsId: 'registry-credentials',
          usernameVariable: 'REGISTRY_USER',
          passwordVariable: 'REGISTRY_TOKEN'
        )]) {
          sh '''
            set +x
            set -eu
            umask 077

            export DOCKER_CONFIG="$(mktemp -d)"
            trap 'rm -rf "$DOCKER_CONFIG"' EXIT

            AUTH="$(printf '%s:%s' "$REGISTRY_USER" "$REGISTRY_TOKEN" | base64 -w0)"

            printf '{"auths": {"%s": {"auth": "%s"}}}' \
              "$REGISTRY" "$AUTH" \
              > "$DOCKER_CONFIG/config.json"
            
            unset AUTH

            buildctl build \
              --frontend dockerfile.v0 \
              --local context=. \
              --local dockerfile=. \
              --output type=image,name="$IMAGE_NAME:$BUILD_NUMBER",push=true
          '''
        }
      }
    }
  }

  post {
    success {
      script {
        if(env.PUBLISH_IMAGE == 'true') {
          echo "Successfully published ${env.IMAGE_NAME}:${env.BUILD_NUMBER}"    
        } else {
          echo "Successfully built and archived OCI image"
        }
      }
    }

    failure{
      echo "Build failed"
    }
  }
}
